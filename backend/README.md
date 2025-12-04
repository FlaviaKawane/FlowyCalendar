Flowy Backend (Full)

Features:
- PostgreSQL (pg) integration
- User auth (register / login) with bcrypt + JWT
- Events CRUD (per-user)
- Reminders + cron job every minute
- Optional email notifications via nodemailer

Setup:
1. Create Postgres DB and run: psql -d yourdb -f flowy_schema.sql
2. Edit .env to set DATABASE_URL and JWT_SECRET (and optional email settings)
3. npm install
4. npm run dev
