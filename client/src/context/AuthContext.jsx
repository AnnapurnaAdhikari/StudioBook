import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchMe,
  loginRequest,
  logoutRequest,
  registerRequest,
} from '../api/auth.js';
import { getStoredToken, setStoredToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const startingToken = getStoredToken();
      if (!startingToken) {
        setInitializing(false);
        return;
      }
      try {
        const currentUser = await fetchMe();
        // A sign-in may have replaced the token while this request was in
        // flight (for example an OAuth callback). Never overwrite that result
        // with the older session this effect started with.
        if (!cancelled && getStoredToken() === startingToken) setUser(currentUser);
      } catch {
        if (!cancelled && getStoredToken() === startingToken) {
          setStoredToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleExpired() {
      setUser(null);
    }
    window.addEventListener('studio:session-expired', handleExpired);
    return () => window.removeEventListener('studio:session-expired', handleExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const result = await loginRequest(email, password);
    setStoredToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (payload) => {
    const result = await registerRequest(payload);
    setStoredToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  // Used after an OAuth redirect, where the server returns a token but the app
  // has not yet verified it or loaded the matching user.
  const completeLogin = useCallback(async (token) => {
    setStoredToken(token);
    try {
      const currentUser = await fetchMe();
      setUser(currentUser);
      return currentUser;
    } catch (error) {
      setStoredToken(null);
      setUser(null);
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // The local session is cleared regardless; the server call is best effort.
    }
    setStoredToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      isStaff: user?.role === 'STAFF',
      isInstructor: user?.role === 'INSTRUCTOR',
      login,
      register,
      completeLogin,
      logout,
    }),
    [user, initializing, login, register, completeLogin, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
