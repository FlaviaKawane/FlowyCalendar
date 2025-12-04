import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from 'pg';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import cron from 'node-cron';
import nodemailer from 'nodemailer';

dotenv.config();
const { Pool } = pkg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

// Helper query
async function query(sql, params) {
  const res = await pool.query(sql, params);
  return res.rows;
}

// --- Auth routes ---
// Register
app.post('/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  const hashed = await bcrypt.hash(password, 10);
  try {
    const rows = await query('INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING id, name, email, created_at', [name||null, email, hashed]);
    const user = rows[0];
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ user, token });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'email may be already in use' });
  }
});

// Login
app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const rows = await query('SELECT * FROM users WHERE email=$1', [email]);
  if (!rows.length) return res.status(400).json({ error: 'invalid credentials' });
  const user = rows[0];
  const ok = await bcrypt.compare(password, user.password_hash || '');
  if (!ok) return res.status(400).json({ error: 'invalid credentials' });
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ user: { id: user.id, name: user.name, email: user.email }, token });
});

// Middleware to require auth
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'no auth' });
  const parts = auth.split(' ');
  if (parts.length !== 2) return res.status(401).json({ error: 'malformed auth' });
  const token = parts[1];
  try {
    const data = jwt.verify(token, JWT_SECRET);
    req.userId = data.userId;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'invalid token' });
  }
}

// --- Events ---
app.get('/events', requireAuth, async (req, res) => {
  const rows = await query('SELECT * FROM events WHERE user_id=$1 ORDER BY start_time ASC', [req.userId]);
  res.json(rows);
});

app.post('/events', requireAuth, async (req, res) => {
  const { title, description, start_time, end_time } = req.body;
  if (!title || !start_time) return res.status(400).json({ error: 'title and start_time required' });
  const rows = await query('INSERT INTO events (user_id, title, description, start_time, end_time) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.userId, title, description||null, start_time, end_time||null]);
  res.status(201).json(rows[0]);
});

app.put('/events/:id', requireAuth, async (req, res) => {
  const id = req.params.id;
  const { title, description, start_time, end_time } = req.body;
  await query('UPDATE events SET title=$1, description=$2, start_time=$3, end_time=$4, updated_at=NOW() WHERE id=$5 AND user_id=$6', [title, description||null, start_time, end_time||null, id, req.userId]);
  const rows = await query('SELECT * FROM events WHERE id=$1 AND user_id=$2', [id, req.userId]);
  res.json(rows[0]);
});

app.delete('/events/:id', requireAuth, async (req, res) => {
  const id = req.params.id;
  await query('DELETE FROM events WHERE id=$1 AND user_id=$2', [id, req.userId]);
  res.json({ success: true });
});

// --- Reminders ---
app.post('/reminders', requireAuth, async (req, res) => {
  const { event_id, reminder_time } = req.body;
  if (!event_id || !reminder_time) return res.status(400).json({ error: 'event_id and reminder_time required' });
  // ensure event belongs to user
  const er = await query('SELECT * FROM events WHERE id=$1 AND user_id=$2', [event_id, req.userId]);
  if (!er.length) return res.status(404).json({ error: 'event not found' });
  const rows = await query('INSERT INTO reminders (event_id, reminder_time) VALUES ($1,$2) RETURNING *', [event_id, reminder_time]);
  res.status(201).json(rows[0]);
});

// manual trigger (for testing)
app.post('/send-reminder/:id', requireAuth, async (req, res) => {
  const id = req.params.id;
  const rows = await query('SELECT r.*, e.title, e.start_time, u.email FROM reminders r JOIN events e ON e.id=r.event_id LEFT JOIN users u ON u.id=e.user_id WHERE r.id=$1 AND u.id=$2', [id, req.userId]);
  if (!rows.length) return res.status(404).json({ error: 'not found' });
  const r = rows[0];
  await sendEmailIfConfigured(r, `Reminder: ${r.title} at ${r.start_time}`);
  await query('UPDATE reminders SET sent=true WHERE id=$1', [id]);
  res.json({ success: true });
});

// --- Notification sender via email (optional) ---
let transporter = null;
if (process.env.EMAIL_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT || 587),
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
}

async function sendEmailIfConfigured(row, message) {
  if (!transporter) {
    console.log('No transporter configured. Would send:', message);
    return;
  }
  const to = row.email || process.env.EMAIL_TO;
  if (!to) {
    console.log('No recipient for email, skipping.');
    return;
  }
  try {
    await transporter.sendMail({ from: process.env.EMAIL_FROM, to, subject: 'Flowy — Lembrete', text: message });
    await query('INSERT INTO notifications (user_id, event_id, reminder_id, type, status, message, sent_at) VALUES ($1,$2,$3,$4,$5,$6,NOW())', [row.user_id||null, row.event_id, row.id, 'email', 'sent', message]);
  } catch (err) {
    console.error('failed sending email', err);
    await query('INSERT INTO notifications (user_id, event_id, reminder_id, type, status, message) VALUES ($1,$2,$3,$4,$5,$6)', [row.user_id||null, row.event_id, row.id, 'email', 'failed', err.message]);
  }
}

// Cron job to check reminders every minute
cron.schedule('* * * * *', async () => {
  try {
    const rows = await query("SELECT r.*, e.title, e.start_time, u.email, u.id as user_id FROM reminders r JOIN events e ON e.id=r.event_id LEFT JOIN users u ON u.id=e.user_id WHERE r.sent=false AND r.reminder_time <= NOW()");
    for (const r of rows) {
      const message = `Reminder: ${r.title} at ${r.start_time}`;
      console.log('Triggering reminder:', message);
      await sendEmailIfConfigured(r, message);
      await query('UPDATE reminders SET sent=true WHERE id=$1', [r.id]);
      await query('INSERT INTO notifications (user_id, event_id, reminder_id, type, status, message, sent_at) VALUES ($1,$2,$3,$4,$5,$6,NOW())', [r.user_id||null, r.event_id, r.id, 'server', 'sent', message]);
    }
  } catch (err) {
    console.error('cron error', err);
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Flowy backend listening on ${PORT}`));
