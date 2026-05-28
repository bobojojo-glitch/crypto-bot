import React, { useState } from 'react';
import api from '../services/api';
import { useAuth } from '../App';

export default function Settings() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({
    business_name: user?.business_name || '',
    google_review_url: user?.google_review_url || '',
    language: user?.language || 'fr',
  });
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSuccess(''); setError(''); setSaving(true);
    try {
      const { data } = await api.put('/auth/me', form);
      updateUser(data.user);
      setSuccess('Paramètres sauvegardés !');
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header"><h1>Paramètres</h1></div>

      <div className="card" style={{ maxWidth: 540 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>Informations de l'établissement</h2>

        {success && <div className="alert alert-success">{success}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={save}>
          <div className="form-group">
            <label>Nom de l'établissement</label>
            <input type="text" name="business_name" value={form.business_name} onChange={handle} required />
          </div>

          <div className="form-group">
            <label>Lien Google Reviews</label>
            <input
              type="url" name="google_review_url" value={form.google_review_url} onChange={handle}
              placeholder="https://g.page/r/votre-etablissement/review"
            />
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              Trouvez votre lien dans Google Business Profile → Demander des avis
            </span>
          </div>

          <div className="form-group">
            <label>Langue par défaut des SMS</label>
            <select name="language" value={form.language} onChange={handle}>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : 'Sauvegarder'}
          </button>
        </form>
      </div>

      <div className="card" style={{ maxWidth: 540, marginTop: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Informations du compte</h2>
        <div style={{ fontSize: 14 }}>
          <p><strong>Email :</strong> {user?.email}</p>
          <p style={{ marginTop: 8 }}><strong>Plan :</strong> {user?.plan}</p>
          <p style={{ marginTop: 8 }}><strong>SMS utilisés ce mois :</strong> {user?.sms_used_this_month || 0}</p>
        </div>
      </div>
    </div>
  );
}
