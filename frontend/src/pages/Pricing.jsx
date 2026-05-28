import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../App';

const PLANS = [
  {
    key: 'basic',
    name: 'Basic',
    price: 89,
    color: '#2563eb',
    features: [
      '100 SMS / mois',
      'Dashboard complet',
      'Filtrage automatique 4★',
      'Stats de base',
      'Support email',
    ],
  },
  {
    key: 'pro',
    name: 'Pro',
    price: 149,
    color: '#7c3aed',
    popular: true,
    features: [
      '300 SMS / mois',
      'Tout Basic +',
      'SMS en français & allemand',
      'Stats avancées',
      'Export CSV',
      'Support prioritaire',
    ],
  },
  {
    key: 'business',
    name: 'Business',
    price: 299,
    color: '#16a34a',
    features: [
      'SMS illimités',
      'Tout Pro +',
      'Multi-établissements (bientôt)',
      'API access',
      'Account manager dédié',
    ],
  },
];

export default function Pricing() {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchParams] = useSearchParams();
  const cancelled = searchParams.get('payment') === 'cancelled';

  const subscribe = async (planKey) => {
    setError(''); setLoading(planKey);
    try {
      const { data } = await api.post('/stripe/create-checkout', { plan: planKey });
      window.location.href = data.url;
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur lors de la redirection vers le paiement');
      setLoading(null);
    }
  };

  const openPortal = async () => {
    setPortalLoading(true);
    try {
      const { data } = await api.post('/stripe/portal');
      window.location.href = data.url;
    } catch (err) {
      setError(err.response?.data?.error || 'Erreur');
      setPortalLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Abonnement</h1>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 4 }}>
            Plan actuel : <strong>{user?.plan || 'trial'}</strong>
          </p>
        </div>
        {user?.stripe_customer_id && (
          <button className="btn btn-ghost" onClick={openPortal} disabled={portalLoading}>
            {portalLoading ? <span className="spinner" /> : '⚙️ Gérer mon abonnement'}
          </button>
        )}
      </div>

      {cancelled && (
        <div className="alert alert-info" style={{ marginBottom: 24 }}>Paiement annulé. Vous pouvez réessayer à tout moment.</div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Trial banner */}
      {user?.plan === 'trial' && (
        <div className="alert alert-info" style={{ marginBottom: 24 }}>
          🎁 Vous êtes en période d'essai (10 SMS gratuits). Souscrivez un plan pour continuer.
        </div>
      )}

      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        {PLANS.map((plan) => {
          const isCurrent = user?.plan === plan.key;
          return (
            <div
              key={plan.key}
              className="card"
              style={{
                flex: '1 1 260px', maxWidth: 340,
                border: plan.popular ? `2px solid ${plan.color}` : undefined,
                position: 'relative',
              }}
            >
              {plan.popular && (
                <div style={{
                  position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)',
                  background: plan.color, color: '#fff', padding: '2px 16px',
                  borderRadius: 99, fontSize: 12, fontWeight: 600,
                }}>
                  Le plus populaire
                </div>
              )}

              <div style={{ color: plan.color, fontWeight: 700, fontSize: 18, marginBottom: 4 }}>{plan.name}</div>
              <div style={{ marginBottom: 16 }}>
                <span style={{ fontSize: 36, fontWeight: 800 }}>{plan.price}</span>
                <span style={{ color: 'var(--muted)', fontSize: 14 }}> CHF / mois</span>
              </div>

              <ul style={{ listStyle: 'none', marginBottom: 24 }}>
                {plan.features.map((f, i) => (
                  <li key={i} style={{ fontSize: 14, padding: '5px 0', display: 'flex', gap: 8 }}>
                    <span style={{ color: plan.color }}>✓</span> {f}
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <div className="btn" style={{ width: '100%', justifyContent: 'center', background: '#f1f5f9', color: 'var(--muted)', cursor: 'default' }}>
                  Plan actuel
                </div>
              ) : (
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center', background: plan.color }}
                  onClick={() => subscribe(plan.key)}
                  disabled={!!loading}
                >
                  {loading === plan.key ? <span className="spinner" /> : `Souscrire — ${plan.price} CHF/mois`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 24, textAlign: 'center' }}>
        Paiement sécurisé via Stripe · Annulation à tout moment · Facturation en CHF
      </p>
    </div>
  );
}
