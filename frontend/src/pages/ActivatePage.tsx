import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  KeyRound,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Utensils
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DigitalPassCard } from '../components/ui/DigitalPassCard';

interface VerifiedCodeInfo {
  codeMask: string;
  batchLabel: string;
  passTier: string;
  entitlementTokens: number;
  benefits: Array<{ code?: string; title?: string; qty?: number }>;
  day1Access: boolean;
  day2Access: boolean;
  starNightAccess: boolean;
  assignedName: string | null;
  assignedEmail: string | null;
  paymentReference: string | null;
  paymentVerified: boolean;
}

export function ActivatePage() {
  const [searchParams] = useSearchParams();
  const { loginWithSession } = useAuth();

  const [step, setStep] = useState<'verify' | 'profile' | 'done'>('verify');
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [codeInfo, setCodeInfo] = useState<VerifiedCodeInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    rollNumber: '',
    collegeName: 'Government Polytechnic Bansdeeh, Ballia',
    department: 'Computer Science & Engineering',
    yearOfStudy: '2nd Year',
    city: 'Ballia',
    emergencyContact: ''
  });

  const [activationResult, setActivationResult] = useState<any>(null);

  const verifyCode = async (targetCode: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ valid: boolean; codeInfo: VerifiedCodeInfo }>(
        '/activation/verify',
        {
          method: 'POST',
          body: JSON.stringify({ code: targetCode })
        }
      );
      setCodeInfo(res.codeInfo);
      if (res.codeInfo.assignedName && !profile.name) {
        setProfile((p) => ({
          ...p,
          name: res.codeInfo.assignedName || '',
          email: res.codeInfo.assignedEmail || ''
        }));
      }
      setStep('profile');
    } catch (err: any) {
      setError(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = searchParams.get('code');
    if (initial) {
      verifyCode(initial);
    }
  }, []);

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    verifyCode(code.trim());
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: any; activation: any }>(
        '/activation/complete',
        {
          method: 'POST',
          body: JSON.stringify({ code: code.trim(), ...profile })
        }
      );
      loginWithSession(res.token, res.user);
      setActivationResult({ ...res.activation, studentName: profile.name, department: profile.department });
      setStep('done');
    } catch (err: any) {
      setError(
        err.details?.length ? `${err.message} (${err.details.join(', ')})` : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div className="space-y-3 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-semibold text-emerald-200">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Prepaid College Pass Activation • Zero Online Payment Required
        </span>
        <h1 className="font-display text-3xl font-bold text-white sm:text-5xl">
          Unique Code Activation
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-slate-300">
          Enter the unique code issued with your offline/college fee receipt to generate your
          Participant ID, Digital QR Entry Pass, and Food Court Entitlements.
        </p>
      </div>

      {/* Stepper */}
      <nav aria-label="Activation progress" className="grid grid-cols-3 gap-3 text-xs">
        {[
          { key: 'verify', label: '1. Verify Code' },
          { key: 'profile', label: '2. Complete Profile' },
          { key: 'done', label: '3. QR Pass & Benefits' }
        ].map((item) => {
          const active = step === item.key;
          return (
            <div
              key={item.key}
              aria-current={active ? 'step' : undefined}
              className={`rounded-xl border px-3 py-2.5 text-center font-semibold ${
                active
                  ? 'border-violet-400 bg-violet-600/25 text-white'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </nav>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {step === 'verify' && (
        <form onSubmit={handleVerifySubmit} className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
          <div>
            <label htmlFor="act-code" className="mb-1.5 block text-sm font-medium text-slate-200">
              Enter College-Issued Unique Code <span aria-hidden="true">*</span>
            </label>
            <input
              id="act-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. FST27-XXXX-XXXX"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="font-mono-code min-h-13 w-full rounded-xl border border-white/15 bg-[#050814] px-4 text-base text-white placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-fuchsia-600 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Verifying with Server...' : 'Verify Unique Code'}
          </button>
        </form>
      )}

      {step === 'profile' && codeInfo && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-emerald-300">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                Valid Prepaid Code Verified ({codeInfo.codeMask})
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase text-white">
                {codeInfo.passTier.replace('_', ' ')} Pass
              </span>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1 rounded-lg bg-black/35 px-3 py-1.5">
                <Utensils className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                {codeInfo.entitlementTokens} Prepaid Food Tokens
              </span>
              {codeInfo.starNightAccess && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-black/35 px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
                  Star Night (14 Feb) Included
                </span>
              )}
              {codeInfo.paymentReference && (
                <span className="rounded-lg bg-black/35 px-3 py-1.5 font-mono-code">
                  Receipt: {codeInfo.paymentReference}
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleCompleteSubmit} className="glass-panel rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">
              Complete Participant Profile
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="p-name" className="mb-1 block text-xs text-slate-300">
                  Full Name *
                </label>
                <input
                  id="p-name"
                  required
                  autoComplete="name"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="p-email" className="mb-1 block text-xs text-slate-300">
                  Email Address *
                </label>
                <input
                  id="p-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="p-phone" className="mb-1 block text-xs text-slate-300">
                  Mobile Number *
                </label>
                <input
                  id="p-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="p-pass" className="mb-1 block text-xs text-slate-300">
                  Portal Password (min 6 chars) *
                </label>
                <input
                  id="p-pass"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={profile.password}
                  onChange={(e) => setProfile({ ...profile, password: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="p-dept" className="mb-1 block text-xs text-slate-300">
                  Department / Branch *
                </label>
                <select
                  id="p-dept"
                  value={profile.department}
                  onChange={(e) => setProfile({ ...profile, department: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                >
                  <option>Computer Science &amp; Engineering</option>
                  <option>Mechanical Engineering</option>
                  <option>Electronics &amp; Communication Engineering</option>
                  <option>Fashion Design &amp; Garment Technology</option>
                  <option>PG Diploma in Sales &amp; Marketing</option>
                  <option>Guest / External Institution</option>
                </select>
              </div>
              <div>
                <label htmlFor="p-year" className="mb-1 block text-xs text-slate-300">
                  Year of Study *
                </label>
                <select
                  id="p-year"
                  value={profile.yearOfStudy}
                  onChange={(e) => setProfile({ ...profile, yearOfStudy: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                >
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>PG / Alumni</option>
                </select>
              </div>
              <div>
                <label htmlFor="p-roll" className="mb-1 block text-xs text-slate-300">
                  College Roll / Enrolment No.
                </label>
                <input
                  id="p-roll"
                  value={profile.rollNumber}
                  onChange={(e) => setProfile({ ...profile, rollNumber: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="p-college" className="mb-1 block text-xs text-slate-300">
                  College / Institution
                </label>
                <input
                  id="p-college"
                  required
                  value={profile.collegeName}
                  onChange={(e) => setProfile({ ...profile, collegeName: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setStep('verify');
                  setCodeInfo(null);
                }}
                className="min-h-12 rounded-xl border border-white/15 px-5 text-xs font-semibold text-slate-300 hover:bg-white/5"
              >
                Use Another Code
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-12 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-fuchsia-600 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
              >
                {loading ? 'Generating Digital Pass...' : 'Activate Account & Generate QR Pass'}
              </button>
            </div>
          </form>
        </div>
      )}

      {step === 'done' && activationResult && (
        <div className="space-y-6">
          <DigitalPassCard
            participantId={activationResult.participantId}
            studentName={activationResult.studentName}
            department={activationResult.department}
            passTier={activationResult.passTier}
            qrPayload={activationResult.qrPayload}
            day1Allowed={activationResult.day1Allowed}
            day2Allowed={activationResult.day2Allowed}
            starNightAllowed={activationResult.starNightAllowed}
            foodTokenBalance={activationResult.foodTokenBalance}
          />

          <div className="glass-panel rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Assigned Entitlements</h2>
            <ul className="grid gap-2 sm:grid-cols-2 text-xs text-slate-200">
              {(activationResult.benefits || []).map((b: any, i: number) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5"
                >
                  <span>{b.title}</span>
                  <span className="font-semibold text-violet-300">×{b.qty ?? 1}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/student"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Open Student Portal
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/events"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-6 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              Register for Events
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
