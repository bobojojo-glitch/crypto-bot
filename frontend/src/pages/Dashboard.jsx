import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../App';

function StatCard({ label, value, sub, color = 'var(--primary)' }) {
  return (
    <div className="card" style={{ flex: 1, minWidth: 160 }}>
      <div style={{ fontSize: 28, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontWeight: 600, marginTop: 4, fontSize: 14 }}>{label}</div>
      {sub && <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Stars({ rating }) {
  return (
    <span>
      {[1,2,3,4,5].map((i) => (
        <span key={i} className="star" style={{ opacity: i <= rating ? 1 : .25 }}>★</span>
      ))}
    </span>
  );
}

const STATUS_LABELS = {
  pending: { label: 'En attente', cls: 'badge-gray' },
  sms_sent: { label: 'SMS envoyé', cls: 'badge-blue' },
  rating_received: { label: 'Note reçue', cls: 'badge-yellow' },
  google_sent: { label: 'Lien Google envoyé', cls: 'badge-green' },
  feedback_sent: { label: 'Feedback interne', cls: 'badge-yellow' },
  completed: { label: 'Terminé ✓', cls: 'badge-green' },
  failed: { label: 'Échec', cls: 'badge-red' },
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const paymentSuccess = searchParams.get('payment') === 'success';

  useEffect(() => {
    api.get('/stats').then(({ data }) => setStats(data)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><span className="spinner" style={{ width: 36, height: 36 }} /></div>;

  const ov = stats?.overview || {};

  return (
    <div>
      {paymentSuccess && (
        <div className="alert alert-success" style={{ marginBottom: 24 }}>
          ✅ Paiement confirmé ! Votre abonnement est maintenant actif.
        </div>
      )}

      <div className="page-header">
        <div>
          <h1>Bonjour, {user?.business_name} 👋</h1>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 4 }}>
            Plan actuel : <strong>{user?.plan || 'trial'}</strong>
            {user?.plan === 'trial' && (
              <> — <Link to="/pricing" style={{ color: 'var(--primary)' }}>Passer à un plan payant</Link></>
            )}
          </p>
        </div>
        <Link to="/customers" className="btn btn-primary">+ Ajouter un client</Link>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
        <StatCard label="SMS envoyés" value={ov.total_sent || 0} sub="Total" />
        <StatCard label="Réponses" value={`${ov.response_rate || 0}%`} sub={`${ov.total_responses || 0} réponses`} color="var(--success)" />
        <StatCard label="Clics Google" value={`${ov.click_rate || 0}%`} sub={`${ov.google_clicks || 0} clics`} color="#7c3aed" />
        <StatCard label="Note moyenne" value={ov.avg_rating ? `${ov.avg_rating} ★` : '—'} sub={`${ov.positive_reviews || 0} avis ≥ 4★`} color="var(--warning)" />
        <StatCard label="En attente" value={ov.pending || 0} sub="SMS à envoyer" color="var(--muted)" />
      </div>

      {/* Recent Activity */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Activité récente</h2>
          <Link to="/customers" style={{ fontSize: 13, color: 'var(--primary)' }}>Voir tous les clients →</Link>
        </div>

        {!stats?.recent_activity?.length ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--muted)' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📱</div>
            <p>Aucune activité pour l'instant.</p>
            <Link to="/customers" className="btn btn-primary" style={{ marginTop: 16 }}>Ajouter votre premier client</Link>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Note</th>
                <th>Statut</th>
                <th>Google</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent_activity.map((c, i) => {
                const s = STATUS_LABELS[c.status] || { label: c.status, cls: 'badge-gray' };
                return (
                  <tr key={i}>
                    <td>{c.name || c.phone}</td>
                    <td>{c.rating ? <Stars rating={c.rating} /> : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                    <td><span className={`badge ${s.cls}`}>{s.label}</span></td>
                    <td>{c.clicked_google ? '✅' : '—'}</td>
                    <td style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {new Date(c.created_at).toLocaleDateString('fr-CH')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
