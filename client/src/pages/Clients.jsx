import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArrowRight, Building2, KeyRound, Pencil, Plus, RotateCcw, UserRoundPlus } from 'lucide-react';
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
  const [createdClientId, setCreatedClientId] = useState('');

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
        setCreatedClientId('');
      } else {
        const result = await http.post('/clients', form);
        setSuccess('Client created successfully.');
        setCreatedClientId(result.client._id);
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
    setCreatedClientId('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setCreatedClientId('');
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
    <div className="clients-page">
      <div className="page-header">
        <div>
          <span className="panel-kicker">CLIENT RELATIONSHIPS</span>
          <h1>Clients</h1>
          <p>Keep client contacts and workspace records organized in one place.</p>
        </div>
        {isAdmin && <span className="client-count">{clients.length} {clients.length === 1 ? 'client' : 'clients'}</span>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success" role="status">{success}{createdClientId && <Link to="/team" className="client-portal-next-step"><KeyRound size={14} aria-hidden="true" /> Set up portal login <ArrowRight size={14} aria-hidden="true" /></Link>}</div>}

      {isAdmin && (
        <div className="card client-create-card">
          <div className="card-heading">
            <span className="card-heading-icon"><UserRoundPlus size={19} aria-hidden="true" /></span>
            <div><h2>{editingId ? 'Edit client' : 'Add a client'}</h2><p>{editingId ? 'Update the contact details for this client.' : 'Create a client record to connect projects, hours and invoices.'}</p></div>
          </div>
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
                {saving ? 'Saving...' : editingId ? <><Pencil size={15} aria-hidden="true" /> Update client</> : <><Plus size={16} aria-hidden="true" /> Add client</>}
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
          <div className="card-heading">
            <span className="card-heading-icon"><Building2 size={19} aria-hidden="true" /></span>
            <div><h2>Client directory</h2><p>Active and archived client records.</p></div>
          </div>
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
                            <><Pencil size={13} aria-hidden="true" /> Edit</>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleArchiveChange(client)}
                          >
                            {client.archived ? <><RotateCcw size={13} aria-hidden="true" /> Restore</> : <><Archive size={13} aria-hidden="true" /> Archive</>}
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
