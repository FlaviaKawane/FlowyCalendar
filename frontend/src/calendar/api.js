import axios from 'axios';
const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function authHeaders(token){
  return { headers: { Authorization: `Bearer ${token}` } };
}

export async function fetchEvents(token){
  const res = await axios.get(`${API}/events`, authHeaders(token));
  return res.data;
}

export async function createEvent(token, body){
  const res = await axios.post(`${API}/events`, body, authHeaders(token));
  return res.data;
}

export async function updateEvent(token, id, body){
  const res = await axios.put(`${API}/events/${id}`, body, authHeaders(token));
  return res.data;
}

export async function deleteEvent(token, id){
  const res = await axios.delete(`${API}/events/${id}`, authHeaders(token));
  return res.data;
}

export async function createReminder(token, body){
  const res = await axios.post(`${API}/reminders`, body, authHeaders(token));
  return res.data;
}
