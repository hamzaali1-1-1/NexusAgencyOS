import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { http } from '../api/http';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { isAuthenticated, authError, login, signup } = useAuth();
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    http.get('/auth/setup-status')
      .then((data) => {
        if (!active) return;
        setSetupRequired(data.setupRequired);
        setIsSignup(false);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not check workspace setup.');
      });
    return () => { active = false; };
  }, []);

  if (isAuthenticated) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isSignup) await signup(name, email, password);
      else await login(email, password, rememberMe);
      navigate('/');
    } catch (err) {
      setError(err.message || (isSignup ? 'Could not create your account' : 'Failed to sign in'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <section className="login-showcase" aria-label="AgencyOS workspace overview">
        <div className="showcase-brand"><span className="auth-mark">N</span><span>Nexus <b>AgencyOS</b></span></div>
        <div className="showcase-copy">
          <span className="panel-kicker">YOUR AGENCY, IN SYNC</span>
          <h2>Make room for<br />great client work.</h2>
          <p>One calm workspace for projects, retainers, team time and billing.</p>
        </div>
        <img className="showcase-image" src="/agency-workspace.svg" alt="Illustration of an agency project dashboard and team collaboration" />
        <div className="showcase-footer">
          <span><i className="showcase-dot" /> Everything in one place</span>
          <span>Clients · Projects · Billing</span>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="auth-brand"><span className="auth-mark">N</span><span>AgencyOS</span></div>
          <span className="panel-kicker">{isSignup ? 'START YOUR WORKSPACE' : 'WELCOME TO YOUR WORKSPACE'}</span>
          <h1>{isSignup ? 'Create your workspace' : 'Welcome back'}</h1>
          <p className="login-sub">
            {isSignup
              ? 'Set up your account manager login. You can add your real clients and team next.'
              : 'Sign in to manage client work, team hours and invoices.'}
          </p>
          {(error || authError) && <div className="alert alert-error" role="alert">{error || authError}</div>}
          <form onSubmit={handleSubmit} className="auth-form">
            {isSignup && (
              <div className="form-field">
                <label htmlFor="name">Your name</label>
                <input id="name" className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" />
              </div>
            )}
            <div className="form-field">
              <label htmlFor="email">Work email</label>
              <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com" />
            </div>
            <div className="form-field">
              <label htmlFor="password">Password</label>
              <div className="password-control"><input id="password" className="input" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={isSignup ? 8 : undefined} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} /><button className="show-password-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
              {isSignup && <small className="password-hint">Use 8–72 characters. Your password is stored securely.</small>}
            </div>
            {!isSignup && <label className="remember-toggle"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /> Remember me for 30 days</label>}
            <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
              {loading ? 'Please wait...' : isSignup ? 'Create account' : 'Sign in'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
          <div className="auth-switch"><Link to="/forgot-password">Forgot password?</Link></div>
          {setupRequired && <div className="auth-switch">First time here? <Link to="/setup">Set up the workspace</Link></div>}
          {!setupRequired && <p className="auth-access-note">Access is managed by your account manager.</p>}
          <div className="role-note">
            <span className="role-note-icon"><ShieldCheck size={17} aria-hidden="true" /></span>
            <span><strong>Private by design</strong><small>Clients only see their own projects, hours and invoices.</small></span>
          </div>
        </div>
      </section>
    </div>
  );
}
