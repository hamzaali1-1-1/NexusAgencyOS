import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { http } from '../api/http';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspaceSettings, setWorkspaceSettings] = useState(null);
  const [workspaceError, setWorkspaceError] = useState('');
  const [theme, setThemeState] = useState('light');
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadWorkspaceSettings = useCallback(async () => {
    try {
      const data = await http.get('/settings');
      setWorkspaceSettings(data.settings);
      setWorkspaceError('');
    } catch (err) {
      setWorkspaceError(err.message || 'Could not load workspace settings.');
    }
  }, []);

  const loadCurrentUser = useCallback(async () => {
    try {
      const data = await http.get('/auth/me');
      setUser(data.user);
      setAuthError('');
      await loadWorkspaceSettings();
    } catch (err) {
      if (err.status !== 401) setAuthError(err.message || 'Could not verify your session.');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadWorkspaceSettings]);

  useEffect(() => {
    localStorage.removeItem('nexus_token');
    loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    const savedTheme = user ? localStorage.getItem(`nexus_theme_${user._id}`) : null;
    const nextTheme = savedTheme === 'dark' ? 'dark' : 'light';
    setThemeState(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, [user?._id]);

  const setTheme = (nextTheme) => {
    setThemeState(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    if (user) localStorage.setItem(`nexus_theme_${user._id}`, nextTheme);
  };

  const login = async (email, password, rememberMe = false) => {
    const data = await http.post('/auth/login', { email, password, rememberMe });
    setUser(data.user);
    setAuthError('');
    await loadWorkspaceSettings();
    return data.user;
  };

  const signup = async (name, email, password, workspaceName) => {
    const data = await http.post('/auth/signup', { name, email, password, workspaceName });
    setUser(data.user);
    setAuthError('');
    await loadWorkspaceSettings();
    return data.user;
  };

  const updateProfile = async (name) => {
    const data = await http.patch('/auth/profile', { name });
    setUser(data.user);
    return data.user;
  };

  const changePassword = (currentPassword, newPassword) =>
    http.put('/auth/password', { currentPassword, newPassword });

  const logoutAll = async () => {
    await http.post('/auth/logout-all', {});
    setUser(null);
    setWorkspaceSettings(null);
  };

  const updateWorkspaceSettings = async (settings) => {
    const data = await http.put('/settings', settings);
    setWorkspaceSettings(data.settings);
    setWorkspaceError('');
    return data.settings;
  };

  const logout = useCallback(() => {
    return http.post('/auth/logout', {}).finally(() => {
      setUser(null);
      setWorkspaceSettings(null);
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        workspaceSettings,
        workspaceError,
        updateWorkspaceSettings,
        theme,
        setTheme,
        isAuthenticated: Boolean(user),
        login,
        signup,
        updateProfile,
        changePassword,
        logoutAll,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
