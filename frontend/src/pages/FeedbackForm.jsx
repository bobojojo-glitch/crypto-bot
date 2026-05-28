import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../services/api';

export default function FeedbackForm() {
  const { customerId } = useParams();
  const [feedback, setFeedback] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!feedback.trim()) return;
    setLoading(true);
    try {
      await api.post(`/customers/${customerId}/feedback`, { feedback });
      setSubmitted(true);
    } catch {
      setError('Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div className="card" style={{ maxWidth: 440, textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 50, marginBottom: 16 }}>🙏</div>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Merci pour votre retour !</h2>
          <p style={{ color: 'var(--muted)' }}>Votre feedback nous aidera à améliorer nos services.</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
      <div className="card" style={{ maxWidth: 440, width: '100%' }}>
        <div style={{ fontSize: 36, textAlign: 'center', marginBottom: 12 }}>💬</div>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8, textAlign: 'center' }}>Votre retour nous aide</h2>
        <p style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
          Comment pouvons-nous améliorer votre expérience ?
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={submit}>
          <div className="form-group">
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={5}
              placeholder="Décrivez votre expérience et ce que nous pouvons améliorer..."
              required
              style={{ resize: 'vertical' }}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
            {loading ? <span className="spinner" /> : 'Envoyer mon retour'}
          </button>
        </form>
      </div>
    </div>
  );
}
