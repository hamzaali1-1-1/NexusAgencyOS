import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Copy, KeyRound, Mail, ShieldAlert, ShieldCheck, UserRoundPlus, UsersRound } from 'lucide-react';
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
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState(false);
  const [portalSavingId, setPortalSavingId] = useState('');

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
    e.preventDefault(); setSaving(true); setError(''); setNotice(''); setCredentials(null);
    try {
      await http.post('/users/team', form);
      setNotice(`Team account created for ${form.name}.`);
      setCredentials({ email: form.email, password: form.password, type: 'team' });
      setCopied(false);
      setForm({ name: '', email: '', password: '' }); await load();
    } catch (err) { setError(err.message || 'Unable to create team account'); }
    finally { setSaving(false); }
  };

  const createPortal = async (client) => {
    setError(''); setNotice(''); setCredentials(null); setCopied(false); setPortalSavingId(client._id);
    try {
      const result = await http.post(`/users/clients/${client._id}/portal`, {});
      if (result.linkedExisting) {
        setNotice(`Existing client account linked to ${client.company}. Its password is unchanged.`);
      } else {
        setNotice(`Read-only portal created for ${client.company}.`);
        setCredentials({ email: result.user.email, password: result.temporaryPassword, type: 'client' });
      }
      await load();
    } catch (err) { setError(err.message || 'Unable to create client portal'); }
    finally { setPortalSavingId(''); }
  };

  const copyCredentials = async () => {
    if (!credentials) return;
    if (!navigator.clipboard?.writeText) {
      setError('Clipboard access is unavailable. Select and copy the login details manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(`Email: ${credentials.email}\nTemporary password: ${credentials.password}`);
      setCopied(true);
    } catch {
      setError('Could not copy login details. Select and copy them manually.');
    }
  };

  const setAccountActive = async (user) => {
    setError('');
    setNotice('');
    setCredentials(null);
    setCopied(false);
    try {
      const active = !user.active;
      const result = await http.patch(`/users/${user._id}/status`, { active });
      setUsers((current) => current.map((item) => item._id === user._id ? result.user : item));
      setNotice(`${user.name}'s account was ${active ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      setError(err.message || 'Unable to update account status');
    }
  };

  const unlinkedClientAccounts = users.filter((account) => account.role === 'client' && !account.clientId);

  return <div className="team-page">
    <div className="page-header">
      <div>
        <span className="panel-kicker">PEOPLE & PERMISSIONS</span>
        <h1>Team & access</h1>
        <p className="team-intro">Manage team logins and set up view-only access for each client.</p>
      </div>
      <Link to="/clients" className="btn btn-secondary"><UsersRound size={15} aria-hidden="true" /> Manage clients</Link>
    </div>

    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {notice && <div className="alert alert-success" role="status"><CheckCircle2 size={17} aria-hidden="true" /> {notice}</div>}
    {credentials && (
      <section className="portal-credentials" aria-live="polite">
        <div className="portal-credentials-heading">
          <span className="portal-credentials-icon"><KeyRound size={18} aria-hidden="true" /></span>
          <div>
            <strong>{credentials.type === 'client' ? 'Client login created' : 'Team login created'}</strong>
            <p>These details are shown once. The app does not email them—share them securely with the account holder.</p>
          </div>
        </div>
        <dl>
          <div><dt>Login email</dt><dd>{credentials.email}</dd></div>
          <div><dt>Temporary password</dt><dd><code>{credentials.password}</code></dd></div>
        </dl>
        <div className="portal-credentials-footer">
          <p>Sign in at <code>/login</code>, then change the password in Settings.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={copyCredentials}>
            {copied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Copy size={14} aria-hidden="true" /> Copy login details</>}
          </button>
        </div>
      </section>
    )}

    <section className="portal-guide">
      <div className="portal-guide-title">
        <span className="card-heading-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
        <div><h2>How client access works</h2><p>A client record and a client login are two separate steps.</p></div>
      </div>
      <ol className="portal-steps">
        <li><span>01</span><div><strong>Add the client</strong><small>Create their company and contact email in Clients.</small></div><Link to="/clients" aria-label="Go to client records"><ArrowRight size={16} /></Link></li>
        <li><span>02</span><div><strong>Create their portal login</strong><small>Use the client list below. The contact email is their login email.</small></div><KeyRound size={17} aria-hidden="true" /></li>
        <li><span>03</span><div><strong>Share the temporary password</strong><small>They sign in at <code>/login</code>; the app does not send credentials automatically.</small></div><Mail size={17} aria-hidden="true" /></li>
      </ol>
      <p className="portal-password-help"><KeyRound size={15} aria-hidden="true" /> After signing in, clients can update passwords under <strong>Settings → Password & security</strong>. If forgotten, use <strong>Forgot password?</strong> on the login screen. Reset emails require the password-recovery delivery settings to be configured.</p>
    </section>

    <section className="card team-create-card">
      <div className="card-heading">
        <span className="card-heading-icon"><UserRoundPlus size={19} aria-hidden="true" /></span>
        <div><h2>Add a team member</h2><p>Team members can view assigned projects, log time and review client work.</p></div>
      </div>
      <form className="form-grid" onSubmit={addMember}>
        <div className="form-field"><label htmlFor="member-name">Full name</label><input id="member-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jordan Lee" /></div>
        <div className="form-field"><label htmlFor="member-email">Email</label><input id="member-email" className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jordan@agency.com" /></div>
        <div className="form-field"><label htmlFor="member-password">Temporary password</label><input id="member-password" className="input" type="password" minLength="8" maxLength="72" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="8–72 characters" /><small className="field-hint">Share this once; the member can change it after signing in.</small></div>
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : <><UserRoundPlus size={15} aria-hidden="true" /> Create team login</>}</button>
      </form>
    </section>

    {unlinkedClientAccounts.length > 0 && (
      <div className="alert alert-warning portal-unlinked-warning" role="status">
        <ShieldAlert size={18} aria-hidden="true" />
        <span><strong>{unlinkedClientAccounts.length} client account{unlinkedClientAccounts.length === 1 ? ' is' : 's are'} not linked to a client record.</strong> These accounts cannot see client-specific projects or invoices. If the contact email matches a client below, link it there; otherwise use a client-specific email to create a portal.</span>
      </div>
    )}

    <section className="card" id="workspace-accounts">
      <div className="card-heading">
        <span className="card-heading-icon"><UsersRound size={19} aria-hidden="true" /></span>
        <div><h2>Workspace accounts</h2><p>Accounts and the client records they can access.</p></div>
      </div>
      {loading ? <div className="loading-box">Loading accounts...</div> : (
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Client access</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {users.map((u) => <tr key={u._id}>
            <td><strong>{u.name}</strong></td>
            <td>{u.email}</td>
            <td><span className={`badge badge-${u.role}`}>{u.role === 'admin' ? 'Account manager' : u.role === 'member' ? 'Team member' : 'Client · view only'}</span></td>
            <td>{u.role === 'client' ? u.clientId?.company || <span className="badge badge-draft" title="This account is not associated with a client record">No client linked</span> : '—'}</td>
            <td><span className={`badge ${u.active === false ? 'badge-archived' : 'badge-active'}`}>{u.active === false ? 'Inactive' : 'Active'}</span></td>
            <td>{u.role === 'admin' ? '—' : <button className="btn btn-secondary btn-sm" type="button" onClick={() => setAccountActive(u)}>{u.active === false ? 'Activate' : 'Deactivate'}</button>}</td>
          </tr>)}
          {users.length === 0 && <tr><td colSpan="6">No accounts found.</td></tr>}
        </tbody></table></div>
      )}
    </section>

    <section className="card portal-access-card">
      <div className="card-heading">
        <span className="card-heading-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
        <div><h2>Client portal access</h2><p>All active client records appear here. A unique email is needed for each login.</p></div>
        <span className="portal-client-count">{clients.length} {clients.length === 1 ? 'client' : 'clients'}</span>
      </div>
      {clients.length === 0 ? (
        <div className="portal-empty"><strong>No active client records yet</strong><p>Add a client in Clients first. Client records marked archived are hidden from this list.</p><Link to="/clients" className="btn btn-secondary"><ArrowRight size={14} /> Go to clients</Link></div>
      ) : (
        <div className="table-wrap"><table><thead><tr><th>Client record</th><th>Login email</th><th>Portal status</th><th>Next step</th></tr></thead><tbody>
          {clients.map((client) => {
            const linkedAccount = users.find((account) => account.role === 'client' && String(account.clientId?._id || account.clientId) === String(client._id));
            const emailAccount = users.find((account) => account.email.toLowerCase() === client.email.toLowerCase());
            const canLinkExisting = !linkedAccount && emailAccount?.role === 'client' && !emailAccount.clientId;
            const emailConflict = !linkedAccount && emailAccount && !canLinkExisting;
            return <tr key={client._id}>
              <td><strong>{client.company}</strong><small className="table-subtext">{client.name}</small></td>
              <td>{client.email}</td>
              <td>
                {linkedAccount ? <span className={`badge ${linkedAccount.active === false ? 'badge-archived' : 'badge-active'}`}>{linkedAccount.active === false ? 'Login inactive' : 'Login ready'}</span>
                  : canLinkExisting ? <span className="badge badge-sent">Existing login to link</span>
                    : emailConflict ? <span className="badge badge-over">Email already in use</span>
                      : <span className="badge badge-draft">Not set up</span>}
                {emailConflict && <small className="table-subtext">{emailAccount.name} · {emailAccount.role === 'admin' ? 'account manager' : emailAccount.role === 'member' ? 'team member' : 'another client'}</small>}
              </td>
              <td>
                {linkedAccount ? linkedAccount.active === false ? <a href="#workspace-accounts" className="portal-next-step">Activate in accounts ↑</a> : <span className="portal-ready">Client can sign in</span>
                  : canLinkExisting ? <button className="btn btn-secondary btn-sm" type="button" disabled={portalSavingId === client._id} onClick={() => createPortal(client)}>{portalSavingId === client._id ? 'Linking...' : 'Link existing login'}</button>
                    : emailConflict ? <Link to="/clients" className="btn btn-secondary btn-sm">Change contact email</Link>
                      : <button className="btn btn-primary btn-sm" type="button" disabled={portalSavingId === client._id} onClick={() => createPortal(client)}>{portalSavingId === client._id ? 'Creating...' : <><KeyRound size={13} aria-hidden="true" /> Create portal login</>}</button>}
              </td>
            </tr>;
          })}
        </tbody></table></div>
      )}
    </section>
  </div>;
}
