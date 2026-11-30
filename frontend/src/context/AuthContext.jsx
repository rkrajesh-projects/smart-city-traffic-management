import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  clearStoredSession,
  getStoredToken,
  getStoredUser,
  setStoredSession,
  setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [initializing, setInitializing] = useState(Boolean(getStoredToken()));
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState('');

  const logout = useCallback((expiredMsg = '') => {
    clearStoredSession();
    setToken(null);
    setUser(null);
    setSessionExpiredMessage(expiredMsg);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout('Your session expired or token is invalid. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let active = true;
    async function verifyExistingSession() {
      if (!token) {
        setInitializing(false);
        return;
      }
      try {
        const profile = await api.me();
        if (active) {
          setUser(profile);
          setStoredSession(token, profile);
        }
      } catch {
        if (active) {
          clearStoredSession();
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setInitializing(false);
      }
    }
    verifyExistingSession();
    return () => {
      active = false;
    };
  }, [token]);

  const login = useCallback(async (credentials) => {
    const res = await api.login(credentials);
    setStoredSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    setSessionExpiredMessage('');
    return res.user;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.register(payload);
    setStoredSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    setSessionExpiredMessage('');
    return res.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isAdmin: user?.role === 'admin',
        initializing,
        sessionExpiredMessage,
        clearSessionExpiredMessage: () => setSessionExpiredMessage(''),
        login,
        register,
        logout: () => logout(''),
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
