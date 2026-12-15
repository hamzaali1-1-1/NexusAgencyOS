import { useEffect, useState } from 'react';
import { Building2, KeyRound, LogOut, Moon, Palette, Save, Settings2, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TIMEZONES = [
  'UTC',
  'Asia/Karachi',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Kolkata',
];

const ROLE_LABELS = {
  admin: 'Account manager',
  member: 'Team member',
  client: 'Client · view only',
};

export default function Settings() {
  const {
    user,
    theme,
    setTheme,
    updateProfile,
    changePassword,
    logoutAll,
    workspaceSettings,
    workspaceError,
    updateWorkspaceSettings,
  } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [workspaceSaving, setWorkspaceSaving] = useState(false);
  const [logoutAllSaving, setLogoutAllSaving] = useState(false);
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [workspaceForm, setWorkspaceForm] = useState({ workspaceName: '', currency: 'USD', timezone: 'UTC' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  useEffect(() => {
    if (workspaceSettings) {
      setWorkspaceForm({
        workspaceName: workspaceSettings.workspaceName,
        currency: workspaceSettings.currency,
        timezone: workspaceSettings.timezone,
      });
    }
  }, [workspaceSettings]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setProfileSaving(true);
    try {
      await updateProfile(name);
      setNotice('Your profile name has been updated.');
    } catch (err) {
      setError(err.message || 'Could not update your profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (passwords.newPassword !== passwords.confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setPasswordSaving(true);
    try {
      await changePassword(passwords.currentPassword, passwords.newPassword);
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNotice('Your password has been changed.');
    } catch (err) {
      setError(err.message || 'Could not change your password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const saveWorkspace = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setWorkspaceSaving(true);
    try {
      await updateWorkspaceSettings(workspaceForm);
      setNotice('Workspace settings have been saved.');
    } catch (err) {
      setError(err.message || 'Could not save workspace settings.');
    } finally {
      setWorkspaceSaving(false);
    }
  };

  const signOutAllDevices = async () => {
    if (!window.confirm('Sign out all active sessions? You will need to sign in again on this device.')) return;
    setError('');
    setNotice('');
    setLogoutAllSaving(true);
    try {
      await logoutAll();
    } catch (err) {
      setError(err.message || 'Could not sign out all sessions.');
    } finally {
      setLogoutAllSaving(false);
    }
  };

  return (
    <div className="settings-page">
      <header className="settings-hero">
        <div className="settings-hero-mark" aria-hidden="true"><Settings2 size={21} /></div>
        <div>
          <span className="panel-kicker">PREFERENCES & SECURITY</span>
          <h1>Settings</h1>
          <p>Manage your account, appearance and workspace preferences.</p>
        </div>
      </header>

      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}
      {workspaceError && <div className="alert alert-error" role="alert">{workspaceError}</div>}

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <a href="#profile">Profile</a>
          <a href="#security">Security</a>
          <a href="#appearance">Appearance</a>
          {user?.role === 'admin' && <a href="#workspace">Workspace</a>}
        </aside>

        <div className="settings-sections">
          <section className="settings-card" id="profile">
            <div className="settings-card-heading">
              <span className="settings-card-icon"><UserRound size={18} aria-hidden="true" /></span>
              <div><h2>Profile</h2><p>Update how your name appears across the workspace.</p></div>
            </div>
            <form onSubmit={saveProfile} className="settings-form">
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="settings-name">Full name</label>
                  <input id="settings-name" className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength="100" required />
                </div>
                <div className="form-field">
                  <label htmlFor="settings-email">Email address</label>
                  <input id="settings-email" className="input" value={user?.email || ''} readOnly />
                </div>
              </div>
              <div className="settings-actions">
                <span className="settings-role">Role <strong>{ROLE_LABELS[user?.role] || user?.role}</strong></span>
                <button className="btn btn-primary" type="submit" disabled={profileSaving || name.trim() === user?.name}>
                  {profileSaving ? 'Saving...' : <><Save size={15} aria-hidden="true" /> Save profile</>}
                </button>
              </div>
            </form>
          </section>

          <section className="settings-card" id="security">
            <div className="settings-card-heading">
              <span className="settings-card-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
              <div><h2>Password & security</h2><p>Confirm your current password before choosing a new one.</p></div>
            </div>
            <form onSubmit={savePassword} className="settings-form">
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="current-password">Current password</label>
                  <input id="current-password" className="input" type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} required />
                </div>
                <div className="form-field">
                  <label htmlFor="new-password">New password</label>
                  <input id="new-password" className="input" type="password" autoComplete="new-password" minLength="8" maxLength="72" value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} required />
                </div>
                <div className="form-field">
                  <label htmlFor="confirm-password">Confirm new password</label>
                  <input id="confirm-password" className="input" type="password" autoComplete="new-password" minLength="8" maxLength="72" value={passwords.confirmPassword} onChange={(event) => setPasswords({ ...passwords, confirmPassword: event.target.value })} required />
                </div>
              </div>
              <div className="settings-actions">
                <span className="settings-hint">Use at least 8 characters.</span>
                <button className="btn btn-primary" type="submit" disabled={passwordSaving}>
                  {passwordSaving ? 'Updating...' : <><KeyRound size={15} aria-hidden="true" /> Change password</>}
                </button>
              </div>
            </form>
            <div className="settings-security-action">
              <span><strong>Active sessions</strong><small>Sign out on every device where this account is currently logged in.</small></span>
              <button type="button" className="btn btn-secondary" onClick={signOutAllDevices} disabled={logoutAllSaving}>
                {logoutAllSaving ? 'Signing out...' : <><LogOut size={15} aria-hidden="true" /> Sign out all devices</>}
              </button>
            </div>
          </section>

          <section className="settings-card" id="appearance">
            <div className="settings-card-heading">
              <span className="settings-card-icon"><Palette size={18} aria-hidden="true" /></span>
              <div><h2>Appearance</h2><p>Your preference is saved on this device for your account.</p></div>
            </div>
            <div className="theme-options" role="group" aria-label="Color theme">
              <button type="button" className={`theme-option${theme === 'light' ? ' selected' : ''}`} onClick={() => setTheme('light')} aria-pressed={theme === 'light'}>
                <span className="theme-preview theme-preview-light"><i /><i /><i /></span>
                <span><strong>Light</strong><small>Bright and clean</small></span>
                <span className="theme-check" aria-hidden="true">{theme === 'light' ? <Sun size={12} /> : ''}</span>
              </button>
              <button type="button" className={`theme-option${theme === 'dark' ? ' selected' : ''}`} onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'}>
                <span className="theme-preview theme-preview-dark"><i /><i /><i /></span>
                <span><strong>Dark</strong><small>Easy on the eyes</small></span>
                <span className="theme-check" aria-hidden="true">{theme === 'dark' ? <Moon size={12} /> : ''}</span>
              </button>
            </div>
          </section>

          {user?.role === 'admin' && (
            <section className="settings-card" id="workspace">
              <div className="settings-card-heading">
                <span className="settings-card-icon"><Building2 size={18} aria-hidden="true" /></span>
                <div><h2>Workspace preferences</h2><p>Set the defaults used throughout your agency workspace.</p></div>
              </div>
              {workspaceSettings ? (
                <form onSubmit={saveWorkspace} className="settings-form">
                  <div className="form-grid">
                    <div className="form-field">
                      <label htmlFor="workspace-name">Workspace name</label>
                      <input id="workspace-name" className="input" value={workspaceForm.workspaceName} onChange={(event) => setWorkspaceForm({ ...workspaceForm, workspaceName: event.target.value })} maxLength="80" required />
                    </div>
                    <div className="form-field">
                      <label htmlFor="workspace-currency">Default currency</label>
                      <select id="workspace-currency" className="select" value={workspaceForm.currency} onChange={(event) => setWorkspaceForm({ ...workspaceForm, currency: event.target.value })}>
                        <option value="USD">USD · US Dollar</option>
                        <option value="PKR">PKR · Pakistani Rupee</option>
                        <option value="GBP">GBP · British Pound</option>
                        <option value="EUR">EUR · Euro</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="workspace-timezone">Dashboard timezone</label>
                      <select id="workspace-timezone" className="select" value={workspaceForm.timezone} onChange={(event) => setWorkspaceForm({ ...workspaceForm, timezone: event.target.value })}>
                        {!TIMEZONES.includes(workspaceForm.timezone) && <option value={workspaceForm.timezone}>{workspaceForm.timezone}</option>}
                        {TIMEZONES.map((timezone) => <option value={timezone} key={timezone}>{timezone.replaceAll('_', ' ')}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="settings-warning">
                    Set the currency before adding retainers or invoices. Existing financial amounts are never converted; invoices keep the currency they were created with.
                  </div>
                  <div className="settings-actions">
                    <span className="settings-hint">Changes apply to dashboard totals and new invoices.</span>
                    <button className="btn btn-primary" type="submit" disabled={workspaceSaving}>
                      {workspaceSaving ? 'Saving...' : <><Save size={15} aria-hidden="true" /> Save workspace</>}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="loading-box">Loading workspace preferences...</div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
