import { useState, useEffect } from 'react';
import { AuthService } from '../services/auth.service.js';

export const useSession = () => {
  const [session, setSession] = useState(null);

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = () => {
    const savedSession = AuthService.getSession();
    if (savedSession) {
      setSession(savedSession);
    }
  };

  const login = async (loginValue, password) => {
    const newSession = await AuthService.login(loginValue, password);
    setSession(newSession);
    return newSession;
  };

  const logout = () => {
    AuthService.logout();
    setSession(null);
  };

  const updateSessionUser = (updates) => {
    const updated = AuthService.updateSession(updates);
    if (updated) {
      setSession(updated);
    }
  };

  return {
    session,
    login,
    logout,
    updateSessionUser,
    checkSession
  };
};