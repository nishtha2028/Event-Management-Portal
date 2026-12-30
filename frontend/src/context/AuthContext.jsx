import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import api, { setUnauthorizedHandler, tokenStore } from '../api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(tokenStore.get());
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));
  const [notice, setNotice] = useState('');

  const clearSession = useCallback((message = '') => {
    tokenStore.clear();
    setToken(null);
    setUser(null);
    setNotice(message);
  }, []);

  // Any 401 (e.g. session replaced by a login elsewhere) drops us back to the login screen.
  useEffect(() => {
    setUnauthorizedHandler((data) => clearSession(data?.code === 'SESSION_INVALIDATED' ? data.message : 'Please sign in again.'));
  }, [clearSession]);

  // Restore the session on page load.
  useEffect(() => {
    if (!token || user) return;
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.data.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token, user]);

  // Real-time channel: the server pushes "force-logout" the moment this account logs in elsewhere.
  useEffect(() => {
    if (!token) return undefined;
    const socket = io({ auth: { token } });
    socket.on('force-logout', (payload) => clearSession(payload.message));
    return () => socket.close();
  }, [token, clearSession]);

  const login = useCallback(async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    tokenStore.set(res.data.data.token);
    setNotice('');
    setUser(res.data.data.user);
    setToken(res.data.data.token);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* already logged out */
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, token, loading, notice, login, logout, setNotice }),
    [user, token, loading, notice, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
