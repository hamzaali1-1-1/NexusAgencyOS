import { useState } from 'react';
import { Link } from 'react-router-dom';
import { http } from '../api/http';

export default function ForgotPassword() {
  const [email, setEmail] = useState(''); const [loading, setLoading] = useState(false); const [sent, setSent] = useState(false); const [error, setError] = useState('');
  const submit = async (event) => { event.preventDefault(); setLoading(true); setError(''); try { await http.post('/auth/forgot-password', { email }); setSent(true); } catch (err) { setError(err.message || 'Unable to request password reset'); } finally { setLoading(false); } };
  return <div className="auth-simple"><section className="login-card"><div className="auth-brand"><span className="auth-mark">N</span><span>Nexus AgencyOS</span></div><span className="panel-kicker">ACCOUNT RECOVERY</span><h1>Forgot your password?</h1><p className="login-sub">Enter the email address on your account. If it matches, reset instructions will be sent.</p>{error && <div className="alert alert-error" role="alert">{error}</div>}{sent ? <div className="alert alert-success" role="status">If an account matches that email, password reset instructions will be sent.</div> : <form className="auth-form" onSubmit={submit}><div className="form-field"><label htmlFor="recovery-email">Email</label><input id="recovery-email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div><button className="btn btn-primary auth-submit" disabled={loading}>{loading ? 'Sending…' : 'Send reset instructions'}</button></form>}<p className="auth-switch"><Link to="/login">Back to sign in</Link></p></section></div>;
}
