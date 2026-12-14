import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { http } from '../api/http';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

export default function Navbar() {
  const { user, logout, isAuthenticated, workspaceSettings } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [logoutError, setLogoutError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const refreshUnread = useCallback(async () => {
    if (!isAuthenticated) return;
    try { const data = await http.get('/notifications?limit=1'); setUnreadCount(data.unreadCount || 0); } catch { /* session state handles authentication errors */ }
  }, [isAuthenticated]);
  useEffect(() => { refreshUnread(); }, [refreshUnread, location.pathname]);
  useRealtimeRefresh(refreshUnread, isAuthenticated);
  useEffect(() => {
    const term = searchTerm.trim();
    if (term.length < 2) { setSearchResults([]); return undefined; }
    const timer = setTimeout(async () => {
      try { const data = await http.get(`/search?q=${encodeURIComponent(term)}`); setSearchResults(data.results || []); }
      catch { setSearchResults([]); }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
    } catch (err) {
      setLogoutError(err.message || 'Could not end the session. Please retry.');
    } finally {
      navigate('/login');
    }
  };

  const isAdmin = user.role === 'admin';
  const isMember = user.role === 'member';
  const isClient = user.role === 'client';
  const roleLabel = isAdmin ? 'Account manager' : isMember ? 'Team member' : 'Client';
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  return (
    <header className="navbar">
      <div className="navbar-left">
        <NavLink to="/" className="brand">
          <span className="brand-dot" />
          {workspaceSettings?.workspaceName || 'Nexus AgencyOS'}
        </NavLink>
        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Dashboard
          </NavLink>
          {(isAdmin || isMember) && (
            <NavLink to="/clients" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Clients
            </NavLink>
          )}
          <NavLink to="/projects" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Projects
          </NavLink>
          <NavLink to="/tasks" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Tasks
          </NavLink>
          <NavLink to="/notifications" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Updates{unreadCount > 0 && <span className="nav-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </NavLink>
          <NavLink to="/time-logs" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Time Log
          </NavLink>
          {(isAdmin || isMember || isClient) && (
            <NavLink to="/retainers" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Retainers
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/team" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Team & Access
            </NavLink>
          )}
          {(isAdmin || isClient) && (
            <NavLink to="/invoices" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Invoices
            </NavLink>
          )}
          <NavLink to="/settings" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Settings
          </NavLink>
        </nav>
        <div className="global-search">
          <input aria-label="Search workspace" placeholder="Search workspace…" value={searchTerm} onFocus={() => setSearchOpen(true)} onChange={(event) => setSearchTerm(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setSearchOpen(false); }} />
          {searchOpen && searchTerm.trim().length >= 2 && <div className="search-results" role="listbox">{searchResults.length ? searchResults.map((result) => {
            const path = result.type === 'client' ? '/clients' : result.type === 'project' ? '/projects' : result.type === 'task' ? '/tasks' : result.type === 'invoice' ? '/invoices' : '/team';
            return <NavLink key={`${result.type}-${result.id}`} to={path} role="option" onClick={() => { setSearchOpen(false); setSearchTerm(''); }}><span><strong>{result.label}</strong><small>{result.type} · {result.detail}</small></span><b>›</b></NavLink>;
          }) : <div className="search-no-results">No matching records</div>}</div>}
          {searchOpen && <button aria-label="Close search" className="search-close" onClick={() => setSearchOpen(false)}>×</button>}
        </div>
      </div>
      <div className="navbar-right">
        {logoutError && <span className="nav-error" role="alert">{logoutError}</span>}
        <span className="account-identity">
          <span className="account-avatar" aria-hidden="true">{initials}</span>
          <span className="account-copy"><strong>{user.name}</strong><small>{roleLabel}</small></span>
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
          Sign out
        </button>
      </div>
    </header>
  );
}
