import { useCallback, useEffect, useState } from 'react';
import { http } from '../api/http';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

export default function Team() {
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [credentials, setCredentials] = useState('');

  const load = useCallback(async () => {
    try {
      const [userRes, clientRes] = await Promise.all([http.get('/users'), http.get('/clients')]);
      setUsers(userRes.users || []); setClients(clientRes.clients || []); setError('');
    } catch (err) { setError(err.message || 'Unable to load workspace accounts'); }
    finally { setLoading(false); }
  }, []);
  useRealtimeRefresh(load);
  useEffect(() => { load(); }, [load]);

  const addMember = async (e) => {
    e.preventDefault(); setSaving(true); setError(''); setNotice(''); setCredentials('');
    try {
      await http.post('/users/team', form);
      setNotice(`Team account created for ${form.name}. Share the temporary password securely.`);
      setCredentials(`${form.email} · ${form.password}`);
      setForm({ name: '', email: '', password: '' }); await load();
    } catch (err) { setError(err.message || 'Unable to create team account'); }
    finally { setSaving(false); }
  };

  const createPortal = async (client) => {
    setError(''); setNotice(''); setCredentials('');
    try {
      const result = await http.post(`/users/clients/${client._id}/portal`, {});
      setNotice(`Read-only portal created for ${client.company}. Share this sign-in once.`);
      setCredentials(`${result.user.email} · ${result.temporaryPassword}`); await load();
    } catch (err) { setError(err.message || 'Unable to create client portal'); }
  };

  const setAccountActive = async (user) => {
    setError('');
    setNotice('');
    try {
      const active = !user.active;
      const result = await http.patch(`/users/${user._id}/status`, { active });
      setUsers((current) => current.map((item) => item._id === user._id ? result.user : item));
      setNotice(`${user.name}'s account was ${active ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      setError(err.message || 'Unable to update account status');
    }
  };

  return <div className="team-page">
    <div className="page-header"><div><h1>Team & access</h1><p className="team-intro">Manage team logins and give clients view-only access to their work.</p></div></div>
    {error && <div className="alert alert-error">{error}</div>}{notice && <div className="alert alert-success">{notice}{credentials && <div className="temporary-credential"><strong>Login details:</strong> {credentials}</div>}</div>}
    <section className="card"><h2>Add a team member</h2><p className="team-help">Team members can view projects, log their own time and review client work.</p>
      <form className="form-grid" onSubmit={addMember}>
        <div className="form-field"><label htmlFor="member-name">Full name</label><input id="member-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jordan Lee" /></div>
        <div className="form-field"><label htmlFor="member-email">Email</label><input id="member-email" className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jordan@agency.com" /></div>
        <div className="form-field"><label htmlFor="member-password">Temporary password</label><input id="member-password" className="input" type="password" minLength="8" maxLength="72" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="8–72 characters" /></div>
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create team login'}</button>
      </form>
    </section>
    <section className="card"><h2>Workspace accounts</h2>{loading ? <div className="loading-box">Loading accounts...</div> : <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Client</th><th>Status</th><th>Access</th></tr></thead><tbody>{users.map((u) => <tr key={u._id}><td><strong>{u.name}</strong></td><td>{u.email}</td><td><span className={`badge badge-${u.role}`}>{u.role === 'admin' ? 'Account manager' : u.role === 'member' ? 'Team member' : 'Client · view only'}</span></td><td>{u.clientId?.company || '—'}</td><td><span className={`badge ${u.active === false ? 'badge-archived' : 'badge-active'}`}>{u.active === false ? 'Inactive' : 'Active'}</span></td><td>{u.role === 'admin' ? '—' : <button className="btn btn-secondary btn-sm" type="button" onClick={() => setAccountActive(u)}>{u.active === false ? 'Activate' : 'Deactivate'}</button>}</td></tr>)}{users.length === 0 && <tr><td colSpan="6">No accounts found.</td></tr>}</tbody></table></div>}</section>
    <section className="card"><h2>Client portal access</h2><p className="team-help">Create a view-only login using each client contact email. A one-time password is shown after account creation.</p><div className="table-wrap"><table><thead><tr><th>Client</th><th>Contact email</th><th>Portal</th><th>Action</th></tr></thead><tbody>{clients.map((client) => { const linked = users.some((u) => u.role === 'client' && String(u.clientId?._id || u.clientId) === String(client._id)); return <tr key={client._id}><td><strong>{client.company}</strong></td><td>{client.email}</td><td><span className={`badge ${linked ? 'badge-active' : 'badge-draft'}`}>{linked ? 'Enabled' : 'Not enabled'}</span></td><td>{linked ? '—' : <button className="btn btn-secondary btn-sm" type="button" onClick={() => createPortal(client)}>Create portal login</button>}</td></tr>; })}{clients.length === 0 && <tr><td colSpan="4">Add a client record first.</td></tr>}</tbody></table></div></section>
  </div>;
}
