import { useCallback, useEffect, useState } from 'react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function TimeLog() {
  const { user } = useAuth();
  const canWrite = user?.role === 'admin' || user?.role === 'member';

  const [logs, setLogs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [overLimitMsg, setOverLimitMsg] = useState('');

  const [filters, setFilters] = useState({ clientId: '', projectId: '', from: '', to: '' });
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    projectId: '',
    hours: '',
    date: todayIso(),
    note: '',
    billable: true,
  });

  const loadMetadata = useCallback(async () => {
    const [projRes, clientRes] = await Promise.all([
      http.get('/projects'),
      http.get('/clients'),
    ]);
    setProjects(projRes.projects || []);
    setClients(clientRes.clients || []);
  }, []);

  const loadLogs = useCallback(async (activeFilters) => {
    const params = new URLSearchParams();
    if (activeFilters.clientId) params.set('clientId', activeFilters.clientId);
    if (activeFilters.projectId) params.set('projectId', activeFilters.projectId);
    if (activeFilters.from) params.set('from', activeFilters.from);
    if (activeFilters.to) params.set('to', activeFilters.to);
    const qs = params.toString();
    const res = await http.get(`/timelogs${qs ? `?${qs}` : ''}`);
    setLogs(res.timeLogs || []);
  }, []);

  useRealtimeRefresh(() => Promise.all([loadMetadata(), loadLogs(filters)]));

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      setError('');
      try {
        await Promise.all([loadMetadata(), loadLogs(filters)]);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load time logs');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadMetadata, loadLogs]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyFilters = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loadLogs(filters);
    } catch (err) {
      setError(err.message || 'Failed to filter time logs');
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = async () => {
    const cleared = { clientId: '', projectId: '', from: '', to: '' };
    setFilters(cleared);
    setLoading(true);
    setError('');
    try {
      await loadLogs(cleared);
    } catch (err) {
      setError(err.message || 'Failed to reset filters');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setOverLimitMsg('');
    setSaving(true);

    try {
      if (editingId) {
        await http.put(`/timelogs/${editingId}`, {
          projectId: form.projectId,
          hours: Number(form.hours),
          date: form.date,
          note: form.note,
          billable: form.billable,
        });
        setSuccess('Time log updated.');
        setEditingId(null);
      } else {
        const res = await http.post('/timelogs', {
          projectId: form.projectId,
          hours: Number(form.hours),
          date: form.date,
          note: form.note,
          billable: form.billable,
        });
        setSuccess('Time log saved.');
        if (res.overLimit) {
          setOverLimitMsg(
            `Warning: Monthly retainer limit exceeded for this client (${res.usage?.used}h / ${res.usage?.allocated}h used).`
          );
        }
      }

      setForm({ projectId: '', hours: '', date: todayIso(), note: '', billable: true });
      await loadLogs(filters);
    } catch (err) {
      setError(err.message || 'Failed to save time log');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (log) => {
    setEditingId(log._id);
    setForm({
      projectId: log.project?._id || '',
      hours: String(log.hours),
      date: new Date(log.date).toISOString().slice(0, 10),
      note: log.note || '',
      billable: log.billable !== false,
    });
    setError('');
    setSuccess('');
    setOverLimitMsg('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm({ projectId: '', hours: '', date: todayIso(), note: '', billable: true });
  };

  const handleDelete = async (id) => {
    setError('');
    setSuccess('');
    try {
      await http.delete(`/timelogs/${id}`);
      setSuccess('Time log deleted.');
      await loadLogs(filters);
    } catch (err) {
      setError(err.message || 'Failed to delete time log');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Time Log</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {overLimitMsg && <div className="alert alert-warning">{overLimitMsg}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {canWrite && (
        <div className="card">
          <h2>{editingId ? 'Edit Time Log' : 'Log Time'}</h2>
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-field">
              <label htmlFor="log-project">Project</label>
              <select
                id="log-project"
                className="select"
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.title} ({p.client?.company || 'Client'})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="log-hours">Hours (0 - 24)</label>
              <input
                id="log-hours"
                className="input"
                type="number"
                step="0.25"
                min="0.01"
                max="24"
                required
                value={form.hours}
                onChange={(e) => setForm({ ...form, hours: e.target.value })}
                placeholder="2.5"
              />
            </div>
            <div className="form-field">
              <label htmlFor="log-date">Date</label>
              <input
                id="log-date"
                className="input"
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label htmlFor="log-note">Note</label>
              <input
                id="log-note"
                className="input"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Work description"
              />
            </div>
            <label className="billable-toggle"><input type="checkbox" checked={form.billable} onChange={(e) => setForm({ ...form, billable: e.target.checked })} /> Billable time</label>
            <div className="actions-row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Update Log' : 'Log Time'}
              </button>
              {editingId && (
                <button type="button" className="btn btn-secondary" onClick={cancelEdit}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Filter Logs</h2>
        <form onSubmit={applyFilters} className="form-grid">
          {user?.role !== 'client' && (
            <div className="form-field">
              <label htmlFor="filter-client">Client</label>
              <select
                id="filter-client"
                className="select"
                value={filters.clientId}
                onChange={(e) => setFilters({ ...filters, clientId: e.target.value })}
              >
                <option value="">All clients</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.company}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="form-field">
            <label htmlFor="filter-project">Project</label>
            <select
              id="filter-project"
              className="select"
              value={filters.projectId}
              onChange={(e) => setFilters({ ...filters, projectId: e.target.value })}
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="filter-from">From</label>
            <input
              id="filter-from"
              className="input"
              type="date"
              value={filters.from}
              onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label htmlFor="filter-to">To</label>
            <input
              id="filter-to"
              className="input"
              type="date"
              value={filters.to}
              onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            />
          </div>
          <div className="actions-row">
            <button type="submit" className="btn btn-primary">Apply</button>
            <button type="button" className="btn btn-secondary" onClick={resetFilters}>
              Reset
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Time Entries</h2>
        {loading ? (
          <div className="loading-box">Loading time logs...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Client</th>
                  <th>Project</th>
                  <th>Member</th>
                  <th>Hours</th>
                  <th>Note</th>
                  <th>Billing</th>
                  {canWrite && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const isOwner = log.user?._id === user?._id;
                  const canModify = canWrite && !log.invoiced && (user?.role === 'admin' || isOwner);
                  return (
                    <tr key={log._id}>
                      <td>{new Date(log.date).toISOString().slice(0, 10)}</td>
                      <td>{log.client?.company || log.client?.name || '-'}</td>
                      <td>{log.project?.title || '-'}</td>
                      <td>{log.user?.name || '-'}</td>
                      <td><strong>{Number(log.hours).toFixed(2)}h</strong></td>
                      <td>{log.note || '-'}{log.billable === false && <span className="badge badge-archived">Non-billable</span>}</td>
                      <td>
                        <span className={`badge ${log.invoiced ? 'badge-done' : 'badge-todo'}`}>
                          {log.invoiced ? 'Invoiced' : 'Uninvoiced'}
                        </span>
                      </td>
                      {canWrite && (
                        <td>
                          {canModify ? (
                            <div className="actions-row">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => startEdit(log)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDelete(log._id)}
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                              {log.invoiced ? 'Locked' : 'Read-only'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={canWrite ? 8 : 7} style={{ color: '#64748b' }}>
                      No time logs match the current filters.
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
