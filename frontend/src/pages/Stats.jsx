import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import api from '../services/api';

function KpiCard({ label, value, color = '#2563eb', sub }) {
  return (
    <div className="card" style={{ flex: 1, minWidth: 140 }}>
      <div style={{ fontSize: 26, fontWeight: 700, color }}>{value}</div>
      <div style={{ fontWeight: 600, fontSize: 14, marginTop: 4 }}>{label}</div>
      {sub && <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/stats').then(({ data: d }) => setData(d)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ textAlign: 'center', padding: 60 }}><span className="spinner" style={{ width: 36, height: 36 }} /></div>;

  const ov = data?.overview || {};
  const trend = (data?.weekly_trend || []).map((w) => ({
    semaine: new Date(w.week).toLocaleDateString('fr-CH', { month: 'short', day: 'numeric' }),
    'Réponses': parseInt(w.responses) || 0,
    'Note moy.': parseFloat(w.avg_rating) || 0,
    'Clics Google': parseInt(w.google_clicks) || 0,
  }));

  const distData = [1,2,3,4,5].map((r) => {
    const found = data?.rating_distribution?.find((d) => d.rating === r);
    return { note: `${r}★`, count: found ? parseInt(found.count) : 0 };
  });

  return (
    <div>
      <div className="page-header">
        <h1>Statistiques</h1>
      </div>

      {/* KPIs */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 28 }}>
        <KpiCard label="SMS envoyés" value={ov.total_sent || 0} />
        <KpiCard label="Taux de réponse" value={`${ov.response_rate || 0}%`} color="#16a34a" sub={`${ov.total_responses || 0} réponses`} />
        <KpiCard label="Taux de clic Google" value={`${ov.click_rate || 0}%`} color="#7c3aed" sub={`${ov.google_clicks || 0} clics`} />
        <KpiCard label="Note moyenne" value={ov.avg_rating ? `${ov.avg_rating}/5` : '—'} color="#d97706" />
        <KpiCard label="Avis positifs (≥4★)" value={ov.positive_reviews || 0} color="#16a34a" />
        <KpiCard label="Feedbacks négatifs" value={ov.negative_reviews || 0} color="#dc2626" />
      </div>

      {/* Trend chart */}
      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>Évolution sur 12 semaines</h2>
        {trend.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px 0', color: 'var(--muted)' }}>Pas encore de données.</div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="semaine" tick={{ fontSize: 12 }} />
              <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
              <YAxis yAxisId="right" orientation="right" domain={[0, 5]} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="Réponses" stroke="#2563eb" strokeWidth={2} dot={false} />
              <Line yAxisId="left" type="monotone" dataKey="Clics Google" stroke="#7c3aed" strokeWidth={2} dot={false} />
              <Line yAxisId="right" type="monotone" dataKey="Note moy." stroke="#d97706" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Rating distribution */}
      <div className="card">
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20 }}>Distribution des notes</h2>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={distData} barSize={40}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="note" tick={{ fontSize: 13 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="count" name="Nombre d'avis" fill="#2563eb" radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
