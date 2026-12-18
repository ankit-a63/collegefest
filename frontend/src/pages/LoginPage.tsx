import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { AuthUser } from '../types';

export function LoginPage() {
  const navigate = useNavigate();
  const { loginWithSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const routeForRole = (role: AuthUser['role']) => {
    if (role === 'student') return '/student';
    if (role === 'food_vendor') return '/vendor';
    if (role === 'gate_volunteer') return '/gate';
    return '/admin';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      loginWithSession(res.token, res.user);
      navigate(routeForRole(res.user.role));
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75dvh] max-w-md items-center px-4 py-12">
      <div className="glass-panel w-full rounded-3xl p-7 space-y-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Role-Based Portal Access
          </span>
          <h1 className="font-display text-2xl font-bold text-white">Sign In to FESTORA 2027</h1>
          <p className="text-xs text-slate-400">
            Students, Food Vendors, Gate Volunteers, Coordinators &amp; Administrators.
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/15 p-3 text-xs text-rose-200">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-slate-300">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3.5 text-sm text-white"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-medium text-slate-300">
                Password
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3.5 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="border-t border-white/10 pt-4 text-center text-xs text-slate-400">
          Have an unused prepaid code?{' '}
          <Link to="/activate" className="font-semibold text-fuchsia-300 hover:underline">
            Activate Code First
          </Link>
        </div>
      </div>
    </div>
  );
}
