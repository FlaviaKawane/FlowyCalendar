import React, { useState } from 'react';
import axios from 'axios';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export default function Login({ onLogin }){
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e){
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (register){
        const res = await axios.post(`${API}/auth/register`, { name, email, password });
        onLogin(res.data.token);
      } else {
        const res = await axios.post(`${API}/auth/login`, { email, password });
        onLogin(res.data.token);
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally { setLoading(false); }
  }

  return (
    <div className="auth">
      <h2>{register ? 'Criar conta' : 'Entrar'}</h2>
      <form onSubmit={submit}>
        {register && <input placeholder="Nome" value={name} onChange={e => setName(e.target.value)} />}
        <input placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
        <input placeholder="Senha" type="password" value={password} onChange={e => setPassword(e.target.value)} />
        <button disabled={loading}>{loading ? '...': (register ? 'Registrar' : 'Entrar')}</button>
      </form>
      {error && <div className="error">{error}</div>}
      <div style={{ marginTop: 12 }}>
        <button onClick={() => setRegister(r => !r)}>{register ? 'Já tenho conta' : 'Criar conta'}</button>
      </div>
    </div>
  );
}
