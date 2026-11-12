import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { Me } from '../lib/types';

interface AuthState {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  register: (data: Record<string, string>) => Promise<Me>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (u: Me) => void;
  can: (perm: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export const homeFor = (u: Me) => (u.role === 'MEMBER' ? '/member' : '/admin');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get<Me>('/auth/me');
      setUser(data);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const { data } = await api.post<Me>('/auth/login', { email, password });
    setUser(data);
    return data;
  };

  const register = async (body: Record<string, string>) => {
    const { data } = await api.post<Me>('/auth/register', body);
    setUser(data);
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
    }
  };

  const can = (perm: string) => !!user?.permissions.includes(perm);

  return <AuthContext.Provider value={{ user, loading, login, register, logout, refresh, setUser, can }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
