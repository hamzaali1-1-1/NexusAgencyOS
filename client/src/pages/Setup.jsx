import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Building2, Eye, EyeOff, UserRoundPlus } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';

export default function Setup() {
  const { isAuthenticated, signup } = useAuth();
  const navigate = useNavigate();
  const [setupRequired, setSetupRequired] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', workspaceName: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { http.get('/auth/setup-status').then((data) => setSetupRequired(data.setupRequired)).catch((err) => { setError(err.message || 'Unable to check workspace setup'); setSetupRequired(false); }); }, []);
  if (isAuthenticated) return <Navigate to="/" replace />;
  if (setupRequired === false) return <Navigate to="/login" replace />;

  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (form.password !== form.confirmPassword) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try { await signup(form.name, form.email, form.password, form.workspaceName); navigate('/'); }
    catch (err) { setError(err.message || 'Unable to create workspace'); }
    finally { setLoading(false); }
  };

  return <div className="auth-simple"><section className="login-card"><div className="auth-brand"><span className="auth-mark">N</span><span>Nexus AgencyOS</span></div><div className="auth-page-icon"><Building2 size={20} aria-hidden="true" /></div><span className="panel-kicker">FIRST ADMIN SETUP</span><h1>Create your workspace</h1><p className="login-sub">Set up the first account manager. Public admin setup closes after this account is created.</p>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {setupRequired === null ? <div className="loading-box">Checking setup…</div> : <form className="auth-form" onSubmit={submit}>
      <div className="form-field"><label htmlFor="setup-name">Full name</label><input id="setup-name" className="input" autoComplete="name" maxLength="100" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
      <div className="form-field"><label htmlFor="setup-email">Email</label><input id="setup-email" className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
      <div className="form-field"><label htmlFor="setup-workspace">Workspace name</label><input id="setup-workspace" className="input" maxLength="80" required value={form.workspaceName} onChange={(e) => setForm({ ...form, workspaceName: e.target.value })} /></div>
      <div className="form-field"><label htmlFor="setup-password">Password</label><div className="password-control"><input id="setup-password" className="input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button className="show-password-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></div>
      <div className="form-field"><label htmlFor="setup-confirm">Confirm password</label><input id="setup-confirm" className="input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></div>
      <button className="btn btn-primary auth-submit" disabled={loading || setupRequired !== true}>{loading ? 'Creating workspace…' : <><UserRoundPlus size={16} aria-hidden="true" /> Create first admin account</>}</button>
    </form>}
  </section></div>;
}
