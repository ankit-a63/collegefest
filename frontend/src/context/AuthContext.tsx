import React, { createContext, useContext, useEffect, useState } from 'react';
import { AuthUser } from '../types';
import { apiRequest, getStoredToken } from '../lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loginWithSession: (token: string, user: AuthUser) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('festora_user');
    if (!saved) return null;
    try {
      return JSON.parse(saved) as AuthUser;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredToken()));

  const refreshUser = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: any }>('/auth/me');
      const normalized: AuthUser = {
        userId: res.user.id,
        email: res.user.email,
        name: res.user.name,
        role: res.user.role,
        studentId: res.user.student_id,
        participantId: res.user.participant_id,
        vendorId: res.user.vendor_id,
        stallId: res.user.stall_id
      };
      setUser(normalized);
      localStorage.setItem('festora_user', JSON.stringify(normalized));
    } catch {
      localStorage.removeItem('festora_token');
      localStorage.removeItem('festora_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const loginWithSession = (token: string, authUser: AuthUser) => {
    localStorage.setItem('festora_token', token);
    localStorage.setItem('festora_user', JSON.stringify(authUser));
    setUser(authUser);
  };

  const logout = () => {
    localStorage.removeItem('festora_token');
    localStorage.removeItem('festora_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginWithSession, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
