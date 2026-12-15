import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Building2,
  Clock3,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  ReceiptText,
  Search,
  Settings2,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { http } from '../api/http';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

const pageTitles = {
  '/': 'Dashboard',
  '/clients': 'Clients',
  '/projects': 'Projects',
  '/tasks': 'Tasks',
  '/notifications': 'Updates',
  '/time-logs': 'Time log',
  '/retainers': 'Retainers',
  '/team': 'Team & access',
  '/invoices': 'Invoices',
  '/settings': 'Settings',
};

const pageIcons = {
  '/': LayoutDashboard,
  '/clients': Building2,
  '/projects': FolderKanban,
  '/tasks': ListTodo,
  '/notifications': Bell,
  '/time-logs': Clock3,
  '/retainers': Gauge,
  '/team': UsersRound,
  '/invoices': ReceiptText,
  '/settings': Settings2,
};

export default function Navbar() {
  const { user, logout, isAuthenticated, workspaceSettings } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [logoutError, setLogoutError] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const refreshUnread = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await http.get('/notifications?limit=1');
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Session state handles authentication errors.
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnread();
  }, [refreshUnread, location.pathname]);
  useRealtimeRefresh(refreshUnread, isAuthenticated);

  useEffect(() => {
    const term = searchTerm.trim();
    if (term.length < 2) {
      setSearchResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await http.get(`/search?q=${encodeURIComponent(term)}`);
        setSearchResults(data.results || []);
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (!isAuthenticated || !user) return null;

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
  const dailyLinks = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/projects', label: 'Projects', icon: FolderKanban },
    { to: '/tasks', label: 'Tasks', icon: ListTodo },
    { to: '/time-logs', label: 'Time log', icon: Clock3 },
    { to: '/notifications', label: 'Updates', icon: Bell, badge: unreadCount },
  ];
  const workspaceLinks = [
    ...((isAdmin || isMember) ? [{ to: '/clients', label: 'Clients', icon: Building2 }] : []),
    { to: '/retainers', label: 'Retainers', icon: Gauge },
    ...((isAdmin || isClient) ? [{ to: '/invoices', label: 'Invoices', icon: ReceiptText }] : []),
    ...(isAdmin ? [{ to: '/team', label: 'Team & access', icon: UsersRound }] : []),
    { to: '/settings', label: 'Settings', icon: Settings2 },
  ];
  const renderLinks = (links) => links.map(({ to, label, icon: Icon, badge, end }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
      onClick={() => setMobileOpen(false)}
    >
      <span className="sidebar-link-icon"><Icon size={17} strokeWidth={1.9} aria-hidden="true" /></span>
      <span>{label}</span>
      {badge > 0 && <span className="sidebar-badge">{badge > 99 ? '99+' : badge}</span>}
    </NavLink>
  ));
  const PageIcon = pageIcons[location.pathname] || LayoutDashboard;

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={`app-sidebar${mobileOpen ? ' mobile-open' : ''}`}>
        <NavLink to="/" className="brand sidebar-brand" onClick={() => setMobileOpen(false)}>
          <span className="brand-dot" aria-hidden="true" />
          <span>{workspaceSettings?.workspaceName || 'Nexus AgencyOS'}</span>
        </NavLink>
        <nav className="sidebar-navigation" aria-label="Main navigation">
          <span className="sidebar-section-label">DAILY WORK</span>
          <div className="sidebar-link-list">{renderLinks(dailyLinks)}</div>
          <span className="sidebar-section-label workspace-label">WORKSPACE</span>
          <div className="sidebar-link-list">{renderLinks(workspaceLinks)}</div>
        </nav>
        <div className="sidebar-footer">
          {logoutError && <p className="nav-error" role="alert">{logoutError}</p>}
          <div className="sidebar-user">
            <span className="account-avatar" aria-hidden="true">{initials}</span>
            <span className="account-copy">
              <strong>{user.name}</strong>
              <small>{roleLabel}</small>
            </span>
          </div>
          <button type="button" className="sidebar-logout" onClick={handleLogout}>
            <LogOut size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <header className="app-topbar">
        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <h1 className="topbar-title"><span className="topbar-title-icon"><PageIcon size={17} strokeWidth={1.9} aria-hidden="true" /></span><span>{pageTitles[location.pathname] || 'Workspace'}</span></h1>
        <div className="global-search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Search workspace"
            placeholder="Search clients, projects, tasks..."
            value={searchTerm}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => setSearchTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSearchOpen(false);
            }}
          />
          {searchOpen && searchTerm.trim().length >= 2 && (
            <div className="search-results" role="listbox">
              {searchResults.length ? searchResults.map((result) => {
                const path = result.type === 'client' ? '/clients'
                  : result.type === 'project' ? '/projects'
                    : result.type === 'task' ? '/tasks'
                      : result.type === 'invoice' ? '/invoices' : '/team';
                return (
                  <NavLink
                    key={`${result.type}-${result.id}`}
                    to={path}
                    role="option"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchTerm('');
                    }}
                  >
                    <span className="search-result-icon" aria-hidden="true">
                      {result.type === 'client' ? <Building2 size={16} />
                        : result.type === 'project' ? <FolderKanban size={16} />
                          : result.type === 'task' ? <ListTodo size={16} />
                            : result.type === 'invoice' ? <ReceiptText size={16} />
                              : <UsersRound size={16} />}
                    </span>
                    <span className="search-result-copy"><strong>{result.label}</strong><small>{result.type} · {result.detail}</small></span>
                    <ArrowUpRight className="search-result-arrow" size={15} aria-hidden="true" />
                  </NavLink>
                );
              }) : <div className="search-no-results">No matching records</div>}
            </div>
          )}
          {searchOpen && (
            <button
              type="button"
              aria-label="Close search"
              className="search-close"
              onClick={() => setSearchOpen(false)}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </header>
    </>
  );
}
