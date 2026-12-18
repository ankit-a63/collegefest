import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Calendar, ShieldCheck, Users, Music, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PublicOverviewResponse } from '../types';

const FestStageCanvas = lazy(() => import('../components/3d/FestStageCanvas'));

export function StarNightPage() {
  const [data, setData] = useState<PublicOverviewResponse | null>(null);

  useEffect(() => {
    apiRequest<PublicOverviewResponse>('/public/overview').then(setData).catch(console.error);
  }, []);

  const starSchedules = (data?.schedules || []).filter((s) => s.category === 'star_night');
  const vipEnabled = data?.settings.star_night_vip_enabled === 'true';
  const capacity = Number(data?.settings.star_night_capacity || 1500);
  const checkedIn = Number(data?.stats.star_night_checked_in || 0);

  return (
    <div className="min-h-screen">
      <section className="relative min-h-[58dvh] flex items-center border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <Suspense fallback={<div className="h-full w-full bg-[#09071a]" />}>
            <FestStageCanvas compact />
          </Suspense>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/55 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-16 sm:px-6 space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/35 bg-black/55 px-4 py-1.5 text-xs font-semibold text-fuchsia-200">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            14 FEBRUARY 2027 • GOVERNMENT POLYTECHNIC BANSDEEH, BALLIA
          </span>
          <h1 className="font-display text-4xl font-bold text-white sm:text-6xl">
            FESTORA Star Night 2027
          </h1>
          <p className="max-w-2xl text-base text-slate-200">
            Headlined by <strong className="text-fuchsia-300">Aastha Singh</strong> &amp;{' '}
            <strong className="text-sky-300">Kallu</strong> at the Main Star Night Arena.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/activate"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 px-5 text-sm font-semibold text-white"
            >
              Activate Your Star Night Pass
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/student"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-black/45 px-5 text-sm font-medium text-white"
            >
              View My QR Pass
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 space-y-12">
        {/* Crowd & Entry Governance */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="glass-panel rounded-2xl p-5 space-y-1">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <Users className="h-4 w-4" aria-hidden="true" /> Arena Capacity
            </p>
            <p className="font-display text-2xl font-bold text-white">
              {checkedIn} / {capacity} Checked In
            </p>
            <p className="text-xs text-slate-400">Live gate verification enforced at Main Arena</p>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-1">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-fuchsia-300">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Access Categories
            </p>
            <p className="font-display text-2xl font-bold text-white">
              {vipEnabled ? 'General & VIP Enabled' : 'General Pass Only'}
            </p>
            <p className="text-xs text-slate-400">Category permissions controlled by Fest Admin</p>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-1">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
              <Music className="h-4 w-4" aria-hidden="true" /> Entry Requirement
            </p>
            <p className="font-display text-2xl font-bold text-white">Activated QR Pass</p>
            <p className="text-xs text-slate-400">Duplicate gate entry automatically blocked</p>
          </div>
        </div>

        {/* Artist Profiles */}
        <div className="space-y-6">
          <h2 className="font-display text-3xl font-bold text-white">Featured Artists</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {(data?.artists || []).map((artist) => (
              <article key={artist.id} className="glass-panel rounded-3xl p-7 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/20 px-3 py-1 text-xs font-semibold text-fuchsia-200">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {artist.performance_date}
                  </span>
                  <span className="text-xs text-slate-400">{artist.stage_name}</span>
                </div>
                <h3 className="font-display text-3xl font-bold text-white">{artist.name}</h3>
                <p className="text-sm font-medium text-sky-300">{artist.role_title}</p>
                <p className="text-sm leading-relaxed text-slate-300">{artist.bio}</p>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs text-slate-300">
                  <p><strong>Stage Slot:</strong> {artist.slot_label}</p>
                  {artist.status_note && <p className="mt-1 text-slate-400">{artist.status_note}</p>}
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Stage Schedule */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Star Night Stage Schedule</h2>
          <div className="space-y-3">
            {starSchedules.map((item) => (
              <div key={item.id} className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300">{item.description}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold text-fuchsia-300">{item.start_time}</p>
                  <p className="text-slate-400">{item.venue}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
