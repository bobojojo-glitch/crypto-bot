import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../App';

export default function Register() {
  const [form, setForm] = useState({ email: '', password: '', business_name: '', language: 'fr' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { data } = await api.post('/auth/register', form);
      login(data.token, data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de la création du compte');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
      <div className="card" style={{ width: '100%', maxWidth: 420 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Créer un compte</h1>
        <p style={{ color: 'var(--muted)', marginBottom: 24, fontSize: 14 }}>14 jours d'essai gratuit</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={submit}>
          <div className="form-group">
            <label>Nom de l'établissement</label>
            <input type="text" name="business_name" value={form.business_name} onChange={handle} required placeholder="Restaurant Le Lac" />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input type="email" name="email" value={form.email} onChange={handle} required />
          </div>
          <div className="form-group">
            <label>Mot de passe (8 caractères min.)</label>
            <input type="password" name="password" value={form.password} onChange={handle} required minLength={8} />
          </div>
          <div className="form-group">
            <label>Langue des SMS</label>
            <select name="language" value={form.language} onChange={handle}>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
            {loading ? <span className="spinner" /> : 'Créer mon compte gratuitement'}
          </button>
        </form>

        <p style={{ marginTop: 20, textAlign: 'center', fontSize: 14, color: 'var(--muted)' }}>
          Déjà un compte ? <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 500 }}>Se connecter</Link>
        </p>
      </div>
    </div>
  );
}
