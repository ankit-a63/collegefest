import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Sparkles, KeyRound, ShieldCheck, LogOut, UserCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const links = [
    { to: '/', label: 'Home' },
    { to: '/events', label: 'Events' },
    { to: '/star-night', label: 'Star Night' },
    { to: '/food-court', label: 'Food Court' },
    { to: '/activate', label: 'Activate Code' }
  ];

  const portalLink = () => {
    if (!user) return { to: '/login', label: 'Sign In' };
    if (user.role === 'student') return { to: '/student', label: 'Student Portal' };
    if (user.role === 'food_vendor') return { to: '/vendor', label: 'Vendor Portal' };
    if (user.role === 'gate_volunteer') return { to: '/gate', label: 'Gate Scanner' };
    return { to: '/admin', label: 'Admin Console' };
  };

  const portal = portalLink();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050814]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-blue-600 to-fuchsia-600 shadow-lg shadow-violet-600/30">
            <Sparkles className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
          <div>
            <span className="font-display block text-base font-bold tracking-tight text-white">
              FESTORA 2027
            </span>
            <span className="block text-[11px] text-slate-400">
              13–14 Feb 2027 • GP Bansdeeh, Ballia
            </span>
          </div>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-2">
          <ul className="hidden lg:flex items-center gap-1">
            {links.map((item) => {
              const active = location.pathname === item.to;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                      active
                        ? 'bg-violet-600/25 text-white border border-violet-400/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-white/10">
            <Link
              to="/activate"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-fuchsia-400/35 bg-fuchsia-500/15 px-3.5 text-xs font-semibold text-fuchsia-200 transition hover:bg-fuchsia-500/25"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Activate
            </Link>
            <Link
              to={portal.to}
              aria-current={location.pathname === portal.to ? 'page' : undefined}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 text-xs font-semibold text-white transition hover:brightness-110"
            >
              {user ? <UserCircle2 className="h-4 w-4" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              {portal.label}
            </Link>
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label="Toggle navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </nav>
      </div>

      {mobileOpen && (
        <div
          id="mobile-primary-nav"
          className="border-t border-white/10 bg-[#070c1e] px-4 py-4 lg:hidden"
        >
          <ul className="space-y-1.5">
            {links.map((item) => {
              const active = location.pathname === item.to;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`block rounded-xl px-4 py-3 text-sm font-medium ${
                      active
                        ? 'bg-violet-600/25 text-white border border-violet-400/30'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                to={portal.to}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-3 text-center text-sm font-semibold text-white"
              >
                {portal.label}
              </Link>
            </li>
            {user && (
              <li>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-slate-300"
                >
                  Log Out ({user.name})
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </header>
  );
}
