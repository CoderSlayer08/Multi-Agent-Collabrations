import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('agentforge_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const verifySession = useCallback(async () => {
    const token = localStorage.getItem('agentforge_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      localStorage.setItem('agentforge_user', JSON.stringify(data.user));
    } catch {
      localStorage.removeItem('agentforge_token');
      localStorage.removeItem('agentforge_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('agentforge_token', data.token);
    localStorage.setItem('agentforge_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const register = async (fullName, email, password) => {
    const { data } = await api.post('/auth/register', {
      full_name: fullName,
      email,
      password,
    });
    localStorage.setItem('agentforge_token', data.token);
    localStorage.setItem('agentforge_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('agentforge_token');
    localStorage.removeItem('agentforge_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
