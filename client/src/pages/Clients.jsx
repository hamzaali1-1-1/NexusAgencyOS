import { useCallback, useEffect, useState } from 'react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

export default function Clients() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const [form, setForm] = useState({ name: '', company: '', email: '', notes: '' });
  const [editingId, setEditingId] = useState(null);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await http.get(`/clients${showArchived && isAdmin ? '?includeArchived=true' : ''}`);
      setClients(data.clients || []);
    } catch (err) {
      setError(err.message || 'Failed to load clients');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showArchived]);

  useRealtimeRefresh(loadClients);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      if (editingId) {
        await http.put(`/clients/${editingId}`, form);
        setSuccess('Client updated successfully.');
      } else {
        await http.post('/clients', form);
        setSuccess('Client created successfully.');
      }
      setForm({ name: '', company: '', email: '', notes: '' });
      setEditingId(null);
      await loadClients();
    } catch (err) {
      setError(err.message || 'Failed to save client');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (client) => {
    setEditingId(client._id);
    setForm({
      name: client.name || '',
      company: client.company || '',
      email: client.email || '',
      notes: client.notes || '',
    });
    setError('');
    setSuccess('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm({ name: '', company: '', email: '', notes: '' });
  };

  const handleArchiveChange = async (client) => {
    setError('');
    setSuccess('');
    if (!client.archived && !window.confirm('Archive this client? Existing projects, time logs and invoices will be preserved.')) return;
    try {
      const action = client.archived ? 'restore' : 'archive';
      await http.patch(`/clients/${client._id}/${action}`, {});
      setSuccess(client.archived ? 'Client restored.' : 'Client archived; its business records were preserved.');
      await loadClients();
    } catch (err) {
      setError(err.message || 'Failed to update client archive status');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Clients</h1>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {isAdmin && (
        <div className="card">
          <h2>{editingId ? 'Edit Client' : 'Add New Client'}</h2>
          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-field">
              <label htmlFor="client-name">Contact Name</label>
              <input
                id="client-name"
                className="input"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Jane Doe"
              />
            </div>
            <div className="form-field">
              <label htmlFor="client-company">Company</label>
              <input
                id="client-company"
                className="input"
                required
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Acme Corp"
              />
            </div>
            <div className="form-field">
              <label htmlFor="client-email">Email</label>
              <input
                id="client-email"
                className="input"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="jane@acme.io"
              />
            </div>
            <div className="form-field">
              <label htmlFor="client-notes">Notes</label>
              <input
                id="client-notes"
                className="input"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional notes"
              />
            </div>
            <div className="actions-row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Update Client' : 'Add Client'}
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
        <div className="page-header client-directory-heading">
          <h2>Client Directory</h2>
          {isAdmin && (
            <label className="archive-filter">
              <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
              Show archived
            </label>
          )}
        </div>
        {loading ? (
          <div className="loading-box">Loading clients...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Email</th>
                  <th>Notes</th>
                  {isAdmin && <th>Status</th>}
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client._id}>
                    <td><strong>{client.company}</strong></td>
                    <td>{client.name}</td>
                    <td>{client.email}</td>
                    <td>{client.notes || '-'}</td>
                    {isAdmin && <td><span className={`badge ${client.archived ? 'badge-archived' : 'badge-active'}`}>{client.archived ? 'Archived' : 'Active'}</span></td>}
                    {isAdmin && (
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEdit(client)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleArchiveChange(client)}
                          >
                            {client.archived ? 'Restore' : 'Archive'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {clients.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 4} style={{ color: '#64748b' }}>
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
