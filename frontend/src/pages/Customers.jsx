import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const STATUS_META = {
  pending: { label: 'En attente', cls: 'badge-gray' },
  sms_sent: { label: 'SMS envoyé', cls: 'badge-blue' },
  rating_received: { label: 'Note reçue', cls: 'badge-yellow' },
  google_sent: { label: 'Google envoyé', cls: 'badge-green' },
  feedback_sent: { label: 'Feedback interne', cls: 'badge-yellow' },
  completed: { label: 'Terminé', cls: 'badge-green' },
  failed: { label: 'Échec', cls: 'badge-red' },
};

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ phone: '', name: '', language: 'fr' });
  const [addError, setAddError] = useState('');
  const [addSuccess, setAddSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const params = { page, limit: 50 };
    if (statusFilter) params.status = statusFilter;
    api.get('/customers', { params })
      .then(({ data }) => { setCustomers(data.customers); setTotal(data.total); })
      .finally(() => setLoading(false));
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setAddError(''); setAddSuccess(''); setSubmitting(true);
    try {
      await api.post('/customers', form);
      setAddSuccess(`Client ajouté ! SMS programmé dans ${parseInt(process.env.REACT_APP_SMS_DELAY) || 60} minutes.`);
      setForm({ phone: '', name: '', language: 'fr' });
      load();
    } catch (err) {
      setAddError(err.response?.data?.error || 'Erreur lors de l\'ajout');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteCustomer = async (id) => {
    if (!confirm('Supprimer ce client ?')) return;
    await api.delete(`/customers/${id}`);
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1>Clients</h1>
        <span style={{ color: 'var(--muted)', fontSize: 14 }}>{total} client(s) au total</span>
      </div>

      {/* Add customer form */}
      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Ajouter un client</h2>
        {addError && <div className="alert alert-error">{addError}</div>}
        {addSuccess && <div className="alert alert-success">{addSuccess}</div>}
        <form onSubmit={submit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ flex: '1 1 180px', marginBottom: 0 }}>
            <label>Téléphone *</label>
            <input
              type="tel" name="phone" value={form.phone} onChange={handle}
              placeholder="+41 79 123 45 67" required
            />
          </div>
          <div className="form-group" style={{ flex: '1 1 180px', marginBottom: 0 }}>
            <label>Nom (optionnel)</label>
            <input type="text" name="name" value={form.name} onChange={handle} placeholder="Marie Dupont" />
          </div>
          <div className="form-group" style={{ flex: '0 0 140px', marginBottom: 0 }}>
            <label>Langue SMS</label>
            <select name="language" value={form.language} onChange={handle}>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ height: 42 }}>
            {submitting ? <span className="spinner" /> : '+ Ajouter'}
          </button>
        </form>
      </div>

      {/* Filter & table */}
      <div className="card">
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Filtrer :</span>
          {['', 'pending', 'sms_sent', 'rating_received', 'google_sent', 'feedback_sent', 'completed'].map((s) => (
            <button
              key={s}
              onClick={() => { setStatusFilter(s); setPage(1); }}
              className="btn btn-ghost btn-sm"
              style={{ background: statusFilter === s ? 'var(--primary)' : undefined, color: statusFilter === s ? '#fff' : undefined }}
            >
              {s ? (STATUS_META[s]?.label || s) : 'Tous'}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}><span className="spinner" style={{ width: 32, height: 32 }} /></div>
        ) : !customers.length ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)' }}>Aucun client trouvé.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nom / Téléphone</th>
                <th>Langue</th>
                <th>Statut</th>
                <th>Note</th>
                <th>Google</th>
                <th>Ajouté le</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const s = STATUS_META[c.status] || { label: c.status, cls: 'badge-gray' };
                return (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{c.name || '—'}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{c.phone}</div>
                    </td>
                    <td><span className="badge badge-gray">{c.language}</span></td>
                    <td><span className={`badge ${s.cls}`}>{s.label}</span></td>
                    <td>
                      {c.rating ? (
                        <span style={{ fontWeight: 600, color: c.rating >= 4 ? 'var(--success)' : 'var(--danger)' }}>
                          {c.rating} ★
                        </span>
                      ) : '—'}
                    </td>
                    <td>{c.clicked_google ? '✅' : '—'}</td>
                    <td style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {new Date(c.created_at).toLocaleDateString('fr-CH')}
                    </td>
                    <td>
                      <button
                        onClick={() => deleteCustomer(c.id)}
                        className="btn btn-danger btn-sm"
                        title="Supprimer"
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {total > 50 && (
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.max(1, p-1))} disabled={page === 1}>← Précédent</button>
            <span style={{ padding: '6px 12px', fontSize: 14 }}>Page {page}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => p+1)} disabled={page * 50 >= total}>Suivant →</button>
          </div>
        )}
      </div>
    </div>
  );
}
