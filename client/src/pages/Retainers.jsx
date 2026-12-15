import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Gauge, Save } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import { formatCurrency } from '../utils/format';

function currentYearMonth() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function Retainers() {
  const { user, workspaceSettings } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canSeeRates = user?.role !== 'member';

  const [month, setMonth] = useState(currentYearMonth());
  const [rows, setRows] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    clientId: '',
    monthlyHours: '40',
    hourlyRate: '150',
  });

  const loadUsage = useCallback(async (selectedMonth) => {
    setLoading(true);
    setError('');
    try {
      const clientRes = await http.get('/clients');
      const clientList = clientRes.clients || [];
      setClients(clientList);

      const usages = await Promise.all(
        clientList.map(async (c) => {
          const u = await http.get(`/retainers/usage/${c._id}?month=${selectedMonth}`);
          return { client: c, usage: u };
        })
      );
      setRows(usages);
    } catch (err) {
      setError(err.message || 'Failed to load retainer usage');
    } finally {
      setLoading(false);
    }
  }, []);

  useRealtimeRefresh(() => loadUsage(month));

  useEffect(() => {
    loadUsage(month);
  }, [loadUsage, month]);

  const handleCreateRetainer = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await http.post('/retainers', {
        clientId: form.clientId,
        monthlyHours: Number(form.monthlyHours),
        hourlyRate: Number(form.hourlyRate),
        active: true,
      });
      setSuccess('Retainer saved and activated.');
      setForm({ clientId: '', monthlyHours: '40', hourlyRate: '150' });
      await loadUsage(month);
    } catch (err) {
      setError(err.message || 'Failed to save retainer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="retainer-page">
      <div className="page-header">
        <div>
          <span className="panel-kicker">CAPACITY & BILLING</span>
          <h1>Retainers</h1>
          <p>Monitor monthly client hours and keep usage within plan.</p>
        </div>
        <div className="actions-row">
          <CalendarDays size={16} aria-hidden="true" />
          <label htmlFor="retainer-month" style={{ fontSize: '0.9rem', fontWeight: 600 }}>
            Reporting month
          </label>
          <input
            id="retainer-month"
            className="input"
            type="month"
            style={{ width: 'auto' }}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {isAdmin && (
        <div className="card retainer-create-card">
          <div className="card-heading">
            <span className="card-heading-icon"><Gauge size={19} aria-hidden="true" /></span>
            <div><h2>Set active retainer</h2><p>Assign a monthly hour allocation and billing rate to a client.</p></div>
          </div>
          <form onSubmit={handleCreateRetainer} className="form-grid">
            <div className="form-field">
              <label htmlFor="ret-client">Client</label>
              <select
                id="ret-client"
                className="select"
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                <option value="">Select client...</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company} ({c.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ret-hours">Monthly Hours</label>
              <input
                id="ret-hours"
                className="input"
                type="number"
                min="0"
                step="1"
                required
                value={form.monthlyHours}
                onChange={(e) => setForm({ ...form, monthlyHours: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label htmlFor="ret-rate">Hourly Rate ({workspaceSettings?.currency || 'USD'})</label>
              <input
                id="ret-rate"
                className="input"
                type="number"
                min="0"
                step="1"
                required
                value={form.hourlyRate}
                onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : <><Save size={15} aria-hidden="true" /> Save retainer</>}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-heading">
          <span className="card-heading-icon"><CalendarDays size={19} aria-hidden="true" /></span>
          <div><h2>Monthly usage</h2><p>Client allocation and consumption for {month}.</p></div>
        </div>
        {loading ? (
          <div className="loading-box">Loading retainer usage...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Allocated</th>
                  <th>Used</th>
                  <th>Remaining</th>
                  {canSeeRates && <th>Rate</th>}
                  <th style={{ minWidth: '220px' }}>Usage Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ client, usage }) => {
                  const pct =
                    usage.allocated > 0
                      ? Math.min(100, Math.round((usage.used / usage.allocated) * 100))
                      : usage.used > 0
                        ? 100
                        : 0;
                  return (
                    <tr key={client._id}>
                      <td>
                        <strong>{client.company}</strong>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{client.name}</div>
                      </td>
                      <td>{usage.allocated}h</td>
                      <td>{usage.used}h</td>
                      <td>{usage.remaining}h</td>
                      {canSeeRates && <td>{formatCurrency(usage.hourlyRate, workspaceSettings?.currency)}/hr</td>}
                      <td>
                        <div className="progress-track">
                          <div
                            className={`progress-fill${usage.overLimit ? ' over' : ''}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '4px' }}>
                          {pct}% utilized
                        </div>
                      </td>
                      <td>
                        {!usage.hasActiveRetainer ? (
                          <span className="badge badge-draft">No Retainer</span>
                        ) : usage.overLimit ? (
                          <span className="badge badge-over">Over Limit</span>
                        ) : (
                          <span className="badge badge-active">On Track</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ color: '#64748b' }}>
                      No clients found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
