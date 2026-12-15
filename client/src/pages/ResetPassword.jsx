import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Save } from 'lucide-react';
import { http } from '../api/http';

export default function ResetPassword() {
  const { token } = useParams(); const [password, setPassword] = useState(''); const [confirmPassword, setConfirmPassword] = useState(''); const [showPassword, setShowPassword] = useState(false); const [loading, setLoading] = useState(false); const [done, setDone] = useState(false); const [error, setError] = useState('');
  const strength = useMemo(() => [password.length >= 8, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length, [password]);
  const submit = async (event) => { event.preventDefault(); setError(''); if (password !== confirmPassword) { setError('Passwords do not match.'); return; } setLoading(true); try { await http.post('/auth/reset-password', { token, password }); setDone(true); } catch (err) { setError(err.message || 'This reset link is invalid or expired'); } finally { setLoading(false); } };
  return <div className="auth-simple">
    <section className="login-card">
      <div className="auth-brand"><span className="auth-mark">N</span><span>Nexus AgencyOS</span></div>
      <div className="auth-page-icon"><KeyRound size={20} aria-hidden="true" /></div>
      <span className="panel-kicker">ACCOUNT RECOVERY</span>
      <h1>Choose a new password</h1>
      <p className="login-sub">Create a strong password to secure your account.</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {done ? (
        <>
          <div className="alert alert-success" role="status">Password changed. You can sign in with your new password.</div>
          <p className="auth-switch"><Link to="/login"><ArrowLeft size={14} aria-hidden="true" /> Go to sign in</Link></p>
        </>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="new-password-reset">New password</label>
            <div className="password-control">
              <input id="new-password-reset" className="input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="show-password-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <div className={`password-strength strength-${strength}`} aria-label={`Password strength: ${['Weak', 'Fair', 'Good', 'Strong', 'Strong'][strength]}`}>
              <span /><span /><span /><span />
            </div>
            <small className="password-hint">Strength: {['Weak', 'Fair', 'Good', 'Strong', 'Strong'][strength]} · Use 8 or more characters.</small>
          </div>
          <div className="form-field">
            <label htmlFor="confirm-password-reset">Confirm password</label>
            <input id="confirm-password-reset" className="input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          </div>
          <button className="btn btn-primary auth-submit" disabled={loading}>
            {loading ? 'Updating…' : <><Save size={15} aria-hidden="true" /> Reset password</>}
          </button>
        </form>
      )}
    </section>
  </div>;
}
