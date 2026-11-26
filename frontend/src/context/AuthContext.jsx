import { useEffect, useMemo, useState } from 'react';
import api, { ensureCsrfToken, refreshCsrfToken, resetCsrfToken } from '../services/api';
import { AuthContext } from './authContextValue';

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        await refreshCsrfToken();
        const response = await api.get('/auth/me');
        if (active) {
          setAdmin(response.data.data.admin);
          setRestoreError('');
        }
      } catch (error) {
        if (active) {
          setAdmin(null);
          setRestoreError(
            error.response?.status === 401
              ? ''
              : error.response?.data?.message || 'Unable to verify the administrator session.'
          );
        }
      } finally {
        if (active) setReady(true);
      }
    }
    restoreSession();
    return () => { active = false; };
  }, []);

  async function login(email, password) {
    await ensureCsrfToken();
    const response = await api.post('/auth/login', { email, password });
    const nextAdmin = response.data.data.admin;
    setAdmin(nextAdmin);
    setRestoreError('');
    return nextAdmin;
  }

  async function logout() {
    try {
      await ensureCsrfToken();
      await api.post('/auth/logout');
      resetCsrfToken();
      setAdmin(null);
    } catch (error) {
      if (error.response?.status === 401) {
        resetCsrfToken();
        setAdmin(null);
        return;
      }
      throw error;
    }
  }

  const value = useMemo(() => ({
    admin,
    ready,
    restoreError,
    login,
    logout,
    isAuthenticated: Boolean(admin),
  }), [admin, ready, restoreError]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
