import React, { useState, useEffect } from 'react';
import Login from './auth/Login';
import CalendarPage from './calendar/Calendar';

export default function App(){
  const [token, setToken] = useState(localStorage.getItem('flowy_token'));

  useEffect(() => {
    const t = localStorage.getItem('flowy_token');
    setToken(t);
  }, []);

  if (!token) return <Login onLogin={(t) => { localStorage.setItem('flowy_token', t); setToken(t); }} />;

  return <CalendarPage token={token} onLogout={() => { localStorage.removeItem('flowy_token'); setToken(null); }} />;
}
