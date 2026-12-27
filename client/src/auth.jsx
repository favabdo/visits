import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, clearSession, getToken, saveSession, savedUser } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (getToken() ? savedUser() : null));
  const [booting, setBooting] = useState(() => Boolean(getToken()));

  useEffect(() => {
    let alive = true;
    if (!getToken()) {
      setBooting(false);
      return;
    }
    authApi
      .me()
      .then(me => {
        if (!alive) return;
        saveSession(getToken(), me);
        setUser(me);
      })
      .catch(() => {
        if (!alive) return;
        clearSession();
        setUser(null);
      })
      .finally(() => alive && setBooting(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('sv-unauthorized', onUnauthorized);
    return () => window.removeEventListener('sv-unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (username, password) => {
    const res = await authApi.login(username, password);
    saveSession(res.token, res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      booting,
      login,
      logout,
      isAdmin: user?.role === 'Admin',
      isManager: user?.role === 'Admin' || user?.role === 'Supervisor',
    }),
    [user, booting, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
