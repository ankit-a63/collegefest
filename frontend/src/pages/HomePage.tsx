import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Calendar,
  Sparkles,
  KeyRound,
  Cpu,
  Music2,
  Utensils,
  Users,
  Bell,
  PhoneCall,
  HelpCircle,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
  Award,
  MapPin,
  Ticket,
  Flame,
  PartyPopper,
  Pause,
  Play,
  QrCode
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { GalleryItem, PublicOverviewResponse } from '../types';
import { CampusMap3D } from '../components/3d/CampusMap3D';
import { ModalDialog } from '../components/ui/ModalDialog';

gsap.registerPlugin(ScrollTrigger);

const FestStageCanvas = lazy(() => import('../components/3d/FestStageCanvas'));

function useCountdown(targetIso: string) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((diff / (1000 * 60)) % 60),
        seconds: Math.floor((diff / 1000) % 60)
      });
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [targetIso]);
  return timeLeft;
}

export function HomePage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<PublicOverviewResponse | null>(null);
  const [scheduleDay, setScheduleDay] = useState<'day_1' | 'day_2'>('day_1');
  const [arenaTab, setArenaTab] = useState<'cultural' | 'technical'>('cultural');
  const [tickerPaused, setTickerPaused] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpStatus, setHelpStatus] = useState('');
  const [helpForm, setHelpForm] = useState({
    requesterName: '',
    requesterContact: '',
    category: 'Activation Code',
    subject: '',
    message: ''
  });
  const [lostFoundItems, setLostFoundItems] = useState<any[]>([]);
  const [lostOpen, setLostOpen] = useState(false);
  const [lostForm, setLostForm] = useState({
    itemType: 'lost' as 'lost' | 'found',
    title: '',
    description: '',
    location: '',
    contactName: '',
    contactPhone: ''
  });

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTickerPaused(true);
    }
    const loadData = async () => {
      try {
        const [overview, lf] = await Promise.all([
          apiRequest<PublicOverviewResponse>('/public/overview'),
          apiRequest<{ items: any[] }>('/community/lost-found')
        ]);
        setData(overview);
        setLostFoundItems(lf.items);
      } catch (err) {
        console.error(err);
      }
    };
    loadData();
    const socket = getSocket();
    socket.on('announcement:new', (ann) => {
      setData((prev) =>
        prev ? { ...prev, announcements: [ann, ...prev.announcements].slice(0, 15) } : prev
      );
    });
    return () => {
      socket.off('announcement:new');
    };
  }, []);

  useEffect(() => {
    if (!data || !rootRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.reveal-section').forEach((sec) => {
        gsap.from(sec, {
          opacity: 0,
          y: 22,
          duration: 0.65,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: sec,
            start: 'top 88%',
            once: true
          }
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [data]);

  const countdown = useCountdown(data?.info.countdownTargetIso || '2027-02-13T09:00:00+05:30');

  const culturalEvents = data?.events.filter((e) => e.category === 'cultural') || [];
  const technicalEvents = data?.events.filter((e) => e.category === 'technical') || [];
  const daySchedule = data?.schedules.filter((s) => s.event_day === scheduleDay) || [];

  const handleQuickActivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCode.trim()) return;
    navigate(`/activate?code=${encodeURIComponent(quickCode.trim())}`);
  };

  const submitHelpDesk = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ ticketCode: string }>('/community/help-desk', {
        method: 'POST',
        body: JSON.stringify(helpForm)
      });
      setHelpStatus(`Ticket ${res.ticketCode} submitted! Coordinators will reply shortly.`);
      setHelpForm({
        requesterName: '',
        requesterContact: '',
        category: 'Activation Code',
        subject: '',
        message: ''
      });
    } catch (err: any) {
      setHelpStatus(err.message || 'Could not submit inquiry.');
    }
  };

  const submitLostFound = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/community/lost-found', {
      method: 'POST',
      body: JSON.stringify(lostForm)
    });
    setLostOpen(false);
    setLostForm({
      itemType: 'lost',
      title: '',
      description: '',
      location: '',
      contactName: '',
      contactPhone: ''
    });
    const lf = await apiRequest<{ items: any[] }>('/community/lost-found');
    setLostFoundItems(lf.items);
  };

  return (
    <div ref={rootRef} className="overflow-x-hidden bg-[#050814]">
      {/* LIVE CAMPUS FESTIVAL RIBBON */}
      <div className="border-b border-amber-400/25 bg-gradient-to-r from-[#23103a] via-[#131942] to-[#2d0c2f] px-4 py-2">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-hidden text-xs font-semibold tracking-wide text-amber-200">
            <PartyPopper className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <p className={`truncate ${tickerPaused ? '' : 'animate-pulse'}`}>
              GOVERNMENT POLYTECHNIC BANSDEEH, BALLIA PRESENTS FESTORA 2027 • 13 &amp; 14 FEBRUARY 2027 •
              STAR NIGHT: AASTHA SINGH &amp; KALLU (14 FEB) • CULTURAL + TECHNICAL MEGA CAMPUS FUNCTION
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTickerPaused((p) => !p)}
            aria-label={tickerPaused ? 'Resume festival banner pulse' : 'Pause festival banner pulse'}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[10px] text-slate-200 hover:bg-black/60"
          >
            {tickerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {tickerPaused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>

      {/* 1. UNIQUE EDITORIAL FESTIVAL POSTER + INTERACTIVE 3D CAMPUS STAGE HERO */}
      <section className="relative border-b border-white/10 bg-[radial-gradient(circle_at_15%_15%,rgba(236,72,153,0.18),transparent_42%),radial-gradient(circle_at_85%_20%,rgba(245,158,11,0.14),transparent_40%),radial-gradient(circle_at_50%_90%,rgba(59,130,246,0.15),transparent_50%)] py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Column: College Function Poster & VIP Pass Stub */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/10 px-4 py-1.5 text-xs font-semibold text-amber-200">
                <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>OFFICIAL COLLEGE ANNUAL FUNCTION</span>
                <span className="text-amber-400/60">•</span>
                <span>13 &amp; 14 FEB 2027</span>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-sky-300">
                  Government Polytechnic Bansdeeh, Ballia (U.P.)
                </p>
                <h1 className="font-display text-5xl font-bold tracking-tight text-white sm:text-6xl xl:text-7xl leading-[0.98]">
                  FESTORA{' '}
                  <span className="bg-gradient-to-r from-amber-300 via-fuchsia-400 to-sky-400 bg-clip-text text-transparent">
                    &apos;27
                  </span>
                </h1>
                <p className="font-display text-lg font-semibold text-fuchsia-200 sm:text-xl">
                  Cultural Fest cum Technical Fest • Two Days. One Campus. Countless Memories.
                </p>
              </div>

              {/* Authentic Festival Pass Ticket Preview */}
              <div className="relative overflow-hidden rounded-2xl border border-amber-400/30 bg-gradient-to-r from-[#140e2e] via-[#1c1038] to-[#0f1738] p-4 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      All-Campus Prepaid Fest Pass
                    </span>
                    <p className="text-sm font-semibold text-white">
                      13 Feb (Day 1) + 14 Feb (Day 2) + Star Night Concert
                    </p>
                    <p className="text-xs text-slate-300">
                      Live Headliners: <strong className="text-fuchsia-300">Aastha Singh</strong> &amp;{' '}
                      <strong className="text-sky-300">Kallu</strong> • Food Tokens Included
                    </p>
                  </div>
                  <Link
                    to="/activate"
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-fuchsia-500 to-violet-600 px-4 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-110"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Get QR Pass
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/activate"
                  className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 px-6 text-sm font-semibold text-white shadow-xl shadow-fuchsia-600/25 transition hover:brightness-110"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Activate Prepaid Code
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/star-night"
                  className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-fuchsia-400/40 bg-fuchsia-500/15 px-5 text-sm font-semibold text-fuchsia-100 transition hover:bg-fuchsia-500/25"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Star Night (14 Feb)
                </Link>
                <Link
                  to="/events"
                  className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 text-sm font-medium text-slate-200 transition hover:bg-white/10"
                >
                  11 Events Lineup
                </Link>
              </div>
            </div>

            {/* Right Column: Framed 3D College Function Stage + Live Fest Card */}
            <div className="lg:col-span-6 space-y-4">
              <div className="relative h-[380px] sm:h-[440px] w-full overflow-hidden rounded-3xl border border-amber-400/25 bg-[#060919] shadow-2xl shadow-violet-950/60">
                <Suspense fallback={<div className="h-full w-full bg-[#090d24]" />}>
                  <FestStageCanvas compact />
                </Suspense>

                {/* Stage Overlay Badges */}
                <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
                  <span className="rounded-full border border-amber-300/35 bg-black/60 px-3 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-md">
                    MAIN CAMPUS STAGE • 3D PREVIEW
                  </span>
                </div>
                <div className="pointer-events-none absolute bottom-4 left-4 right-28 rounded-2xl border border-white/15 bg-black/60 p-3 backdrop-blur-md">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300">
                    14 Feb Star Night Finale
                  </p>
                  <p className="font-display text-sm font-bold text-white">
                    Aastha Singh &amp; Kallu • Main Arena, GP Bansdeeh
                  </p>
                </div>
              </div>

              {/* 2. FEST COUNTDOWN STRIP */}
              <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    Doors Open • 13 Feb 2027 (09:00 AM)
                  </p>
                  <p className="text-xs text-slate-300">
                    {data?.stats.activated_participants ?? 1} Passes Activated • {data?.stats.total_events ?? 11} Events •{' '}
                    {data?.stats.total_stalls ?? 3} Food Stalls
                  </p>
                </div>
                <div className="grid grid-cols-4 gap-2" aria-label="Countdown timer">
                  {[
                    { label: 'D', value: countdown.days },
                    { label: 'H', value: countdown.hours },
                    { label: 'M', value: countdown.minutes },
                    { label: 'S', value: countdown.seconds }
                  ].map((u) => (
                    <div
                      key={u.label}
                      className="min-w-[46px] rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 text-center"
                    >
                      <span className="font-display block text-base font-bold text-white">
                        {String(u.value).padStart(2, '0')}
                      </span>
                      <span className="text-[9px] font-semibold text-slate-400">{u.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CAMPUS FUNCTION SPIRIT BAR */}
      <section className="border-b border-white/10 bg-[#080d22] py-6">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 sm:px-6 md:grid-cols-4">
          {[
            { title: '6 Cultural Stages', sub: 'Dance, Singing, Drama, Fashion & Poetry', accent: 'text-fuchsia-300' },
            { title: '5 Technical Arenas', sub: 'Coding, Robotics, Quiz, Expo & Posters', accent: 'text-sky-300' },
            { title: 'Star Night 14 Feb', sub: 'Aastha Singh & Kallu Live on Campus', accent: 'text-amber-300' },
            { title: 'Cashless Food Mela', sub: 'Prepaid Digital Food Tokens at Stalls', accent: 'text-emerald-300' }
          ].map((b) => (
            <div key={b.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className={`font-display text-base font-bold ${b.accent}`}>{b.title}</p>
              <p className="mt-1 text-xs text-slate-300">{b.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. ABOUT THE COLLEGE FUNCTION & DEPARTMENTS */}
      <section id="about" className="reveal-section mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Section 03 • Host Campus &amp; Branches
            </span>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Government Polytechnic Bansdeeh, Ballia
            </h2>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Hosted at <strong>{data?.info.college.portalTitle || 'Government Polytechnic Bansdeeh, Ballia'}</strong>{' '}
              ({data?.info.college.affiliation || 'AICTE Approved & BTEUP Affiliated'}), FESTORA 2027
              brings all campus branches together for two unforgettable days of competitions, stage
              performances, food stalls, and Star Night celebrations.
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
              {(data?.info.college.branches || []).map((b) => (
                <div
                  key={b}
                  className="flex items-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-medium text-indigo-100"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#121636] to-[#080c20] p-6 space-y-4 shadow-xl">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Official Institutional Information (gpballia.com)
              </p>
              <div className="space-y-2.5 text-sm text-slate-300">
                <p>
                  <strong className="text-white">Principal:</strong>{' '}
                  {data?.info.college.principal || 'Mr. Abhishek Anand'}
                </p>
                <p>
                  <strong className="text-white">PPP Partner:</strong>{' '}
                  {data?.info.college.model || 'Prerna Group'}
                </p>
                <p>
                  <strong className="text-white">Campus Address:</strong>{' '}
                  {data?.info.college.address || 'Husainabad, Banshdeeh, Ballia, UP - 277219'}
                </p>
                <p className="text-xs text-slate-400 pt-1">{data?.info.college.vision}</p>
              </div>
              <a
                href="https://gpballia.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 hover:underline"
              >
                Visit Official Website (gpballia.com)
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 4 & 5. INTERACTIVE CULTURAL & TECHNICAL ARENAS */}
      <section id="events" className="reveal-section border-y border-white/10 bg-[#070b1d] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">
                Sections 04 &amp; 05 • Campus Competitions
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold text-white">
                Explore Cultural &amp; Technical Stages
              </h2>
            </div>

            <div className="inline-flex rounded-2xl border border-white/15 bg-black/45 p-1">
              <button
                type="button"
                onClick={() => setArenaTab('cultural')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  arenaTab === 'cultural'
                    ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Music2 className="h-4 w-4" aria-hidden="true" />
                Cultural Stage ({culturalEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setArenaTab('technical')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  arenaTab === 'technical'
                    ? 'bg-gradient-to-r from-sky-600 to-violet-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Cpu className="h-4 w-4" aria-hidden="true" />
                Technical Arena ({technicalEvents.length})
              </button>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(arenaTab === 'cultural' ? culturalEvents : technicalEvents).map((ev) => (
              <article
                key={ev.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 transition hover:-translate-y-0.5 ${
                  ev.category === 'cultural'
                    ? 'border-fuchsia-400/25 bg-gradient-to-br from-[#190d2e] to-[#0a0f26]'
                    : 'border-sky-400/25 bg-gradient-to-br from-[#0b1838] to-[#090d22]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`rounded-full px-3 py-0.5 font-semibold ${
                        ev.category === 'cultural'
                          ? 'bg-fuchsia-500/20 text-fuchsia-200'
                          : 'bg-sky-500/20 text-sky-200'
                      }`}
                    >
                      {ev.event_day === 'day_1' ? '13 Feb • Day 1' : '14 Feb • Day 2'}
                    </span>
                    <span className="font-mono-code text-[11px] text-amber-300">{ev.start_time}</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">{ev.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{ev.description}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs">
                  <span className="text-slate-400">{ev.venue}</span>
                  <Link
                    to={`/events?category=${ev.category}`}
                    className="font-semibold text-white hover:text-amber-300"
                  >
                    Participate →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6 & 7. STAR NIGHT CONCERT FLYER + ARTIST SHOWCASE */}
      <section id="star-night" className="reveal-section mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#230b3b] via-[#131138] to-[#06091a] p-7 sm:p-12 shadow-2xl">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-400/15 px-3.5 py-1 text-xs font-bold text-amber-200">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                GRAND STAR NIGHT • 14 FEBRUARY 2027
              </span>
              <h2 className="font-display text-4xl font-bold text-white sm:text-5xl">
                Aastha Singh &amp; Kallu
              </h2>
              <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
                The biggest night at <strong>Government Polytechnic Bansdeeh, Ballia</strong>!
                Experience live music, stage lighting, and campus energy on{' '}
                <strong>14 February 2027</strong>. Entry is strictly via activated QR pass.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/star-night"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-500 px-5 text-sm font-bold text-slate-950"
                >
                  Open Star Night Page
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <span className="inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-black/40 px-4 text-xs text-slate-200">
                  Arena Capacity: {data?.settings.star_night_capacity || '1500'}
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 grid gap-4 sm:grid-cols-2">
              {(data?.artists || []).map((artist) => (
                <div
                  key={artist.id}
                  className="rounded-2xl border border-fuchsia-400/30 bg-black/45 p-5 space-y-2.5 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                      {artist.performance_date}
                    </span>
                    <Sparkles className="h-4 w-4 text-fuchsia-300" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-white">{artist.name}</h3>
                  <p className="text-xs font-semibold text-fuchsia-300">{artist.role_title}</p>
                  <p className="text-xs leading-relaxed text-slate-300">{artist.bio}</p>
                  <p className="border-t border-white/10 pt-2 text-[11px] text-slate-400">
                    {artist.stage_name} • {artist.slot_label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. TWO-DAY FUNCTION TIMELINE */}
      <section id="schedule" className="reveal-section border-y border-white/10 bg-[#070b1d] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-indigo-300">
                Section 08 • Program Flow
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold text-white">2-Day Function Schedule</h2>
            </div>

            <div className="inline-flex rounded-xl border border-white/10 bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setScheduleDay('day_1')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  scheduleDay === 'day_1' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Day 1 • 13 Feb 2027
              </button>
              <button
                type="button"
                onClick={() => setScheduleDay('day_2')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  scheduleDay === 'day_2' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Day 2 • 14 Feb 2027
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {daySchedule.map((item) => (
              <div key={item.id} className="glass-panel rounded-2xl p-5 flex gap-4">
                <div className="shrink-0 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-center h-fit min-w-[100px]">
                  <span className="block text-xs font-bold text-amber-300">{item.start_time}</span>
                  <span className="block text-[10px] text-slate-400">{item.end_time}</span>
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold text-white">{item.title}</h3>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                      {item.category.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{item.description}</p>
                  <p className="text-[11px] text-slate-400">
                    Venue: {item.venue} {item.speaker_or_artist ? `• ${item.speaker_or_artist}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9 & 10. REGISTRATION DESK + UNIQUE CODE ACTIVATION KIOSK */}
      <section id="activate-cta" className="reveal-section mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="glass-panel rounded-3xl p-8 space-y-5">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
              Section 09 • Prepaid College Registration
            </span>
            <h2 className="font-display text-2xl font-bold text-white">
              Already Paid at College? No Repayment Needed.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              All fest fees have already been collected via approved college offline counters. Activate
              your issued unique code to unlock your Digital QR Entry Pass, Event Registrations, and
              Food Court Tokens.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/events"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 px-5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                Register for Competitions
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Student / Staff Login
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#1d1138] to-[#0a102b] p-8 space-y-5 shadow-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Section 10 • Priority Pass Kiosk
            </span>
            <h2 className="font-display text-2xl font-bold text-white">Unique Code Activation</h2>
            <p className="text-sm text-slate-300">
              Enter your unique activation code to verify your pass tier and generate your QR Pass.
            </p>
            <form onSubmit={handleQuickActivate} className="space-y-3">
              <label htmlFor="quick-code-input" className="block text-xs font-medium text-slate-300">
                Activation Code
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="quick-code-input"
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder="Enter unique code (e.g. FST27-XXXX)"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  required
                  className="font-mono-code min-h-12 flex-1 rounded-xl border border-white/15 bg-[#050814] px-4 text-sm text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-fuchsia-600 px-6 text-sm font-bold text-slate-950 hover:brightness-110"
                >
                  Verify Code
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* 11. CAMPUS MELA FOOD COURT */}
      <section id="food-court" className="reveal-section border-y border-white/10 bg-[#070b1d] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-400">
                <Utensils className="h-4 w-4" aria-hidden="true" /> Section 11 • Campus Food Mela
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold text-white">Prepaid Food Court Stalls</h2>
            </div>
            <Link to="/food-court" className="text-sm font-semibold text-amber-300 hover:underline">
              Explore Full Menus &amp; Order →
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {(data?.stalls || []).map((stall) => {
              const items = (data?.foodItems || []).filter((i) => i.stall_id === stall.id);
              return (
                <div key={stall.id} className="glass-panel rounded-2xl p-6 space-y-4 border-amber-400/20">
                  <div>
                    <span className="font-mono-code text-[11px] text-amber-300">{stall.location_zone}</span>
                    <h3 className="font-display mt-1 text-xl font-bold text-white">{stall.name}</h3>
                    <p className="text-xs text-slate-400">{stall.cuisine_type}</p>
                  </div>
                  <ul className="space-y-2 border-t border-white/10 pt-3 text-xs">
                    {items.slice(0, 3).map((item) => (
                      <li key={item.id} className="flex items-center justify-between text-slate-200">
                        <span>{item.name}</span>
                        <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-200">
                          {item.token_cost} Token{item.token_cost > 1 ? 's' : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 12. INTERACTIVE CAMPUS MAP */}
      <section id="campus-map" className="reveal-section mx-auto max-w-7xl px-4 py-16 sm:px-6 space-y-8">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-sky-400">
            <MapPin className="h-4 w-4" aria-hidden="true" /> Section 12 • Fest Grounds
          </span>
          <h2 className="font-display mt-1 text-3xl font-bold text-white">Interactive Campus Map</h2>
        </div>
        <CampusMap3D zones={data?.campusZones || []} />
      </section>

      {/* 13. ORGANIZING COMMITTEE & 14. SPONSORS */}
      <section className="reveal-section border-y border-white/10 bg-[#070b1d] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-14">
          <div className="space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-violet-400">
                <Users className="h-4 w-4" aria-hidden="true" /> Section 13 • Organizing Committee
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold text-white">Fest Leadership</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  role: 'Patron & Principal',
                  name: 'Mr. Abhishek Anand',
                  dept: 'Principal, Government Polytechnic Bansdeeh, Ballia'
                },
                {
                  role: 'Fest Coordinator',
                  name: 'Event Coordination Office',
                  dept: 'Overall Cultural & Technical Operations'
                },
                {
                  role: 'Cultural Committee',
                  name: 'Cultural Fest Lead',
                  dept: 'Main Arena, Dance, Music, Drama & Star Night'
                },
                {
                  role: 'Technical Committee',
                  name: 'Technical Fest Lead',
                  dept: 'Coding, Robotics, Quiz & Innovation Pavilion'
                }
              ].map((m) => (
                <div key={m.role} className="glass-panel rounded-2xl p-5 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    {m.role}
                  </span>
                  <h3 className="font-display text-lg font-bold text-white">{m.name}</h3>
                  <p className="text-xs text-slate-400">{m.dept}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
                <Award className="h-4 w-4" aria-hidden="true" /> Section 14 • Partners
              </span>
              <h2 className="font-display mt-1 text-3xl font-bold text-white">Sponsors &amp; Partners</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(data?.sponsors || []).map((sp) => (
                <div key={sp.id} className="glass-panel rounded-2xl p-5 space-y-2">
                  <span className="inline-block rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-amber-200">
                    {sp.tier} Partner
                  </span>
                  <h3 className="font-display text-base font-bold text-white">{sp.name}</h3>
                  {sp.tagline && <p className="text-xs text-slate-400">{sp.tagline}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 15. GALLERY & 16. LIVE ANNOUNCEMENTS */}
      <section className="reveal-section mx-auto max-w-7xl px-4 py-16 sm:px-6 space-y-14">
        <div className="space-y-6">
          <h2 className="font-display text-3xl font-bold text-white">Festival Gallery</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(data?.gallery || []).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className="group glass-panel overflow-hidden rounded-2xl text-left transition hover:border-amber-400/40"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                  <img
                    src={item.media_url}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    {item.category}
                  </span>
                  <h3 className="font-display mt-0.5 text-sm font-bold text-white">{item.title}</h3>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div id="announcements" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display flex items-center gap-2 text-3xl font-bold text-white">
              <Bell className="h-6 w-6 text-fuchsia-400" aria-hidden="true" />
              Live Campus Noticeboard
            </h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs text-emerald-300">
              Live Sync Enabled
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {(data?.announcements || []).slice(0, 6).map((a) => (
              <article key={a.id} className="glass-panel rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                      a.priority === 'urgent'
                        ? 'bg-rose-500/20 text-rose-200'
                        : a.priority === 'important'
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-sky-500/20 text-sky-200'
                    }`}
                  >
                    {a.priority}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(a.created_at).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-white">{a.title}</h3>
                <p className="text-xs leading-relaxed text-slate-300">{a.message}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 17. CONTACT, FAQS, LOST & FOUND */}
      <section id="contact" className="reveal-section border-t border-white/10 bg-[#070b1d] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            <h2 className="font-display text-3xl font-bold text-white">Contact, Help Desk &amp; FAQs</h2>
            <div className="space-y-3">
              {[
                {
                  q: 'Do I need to pay online while activating my unique code?',
                  a: 'No. All participant fees are collected offline or via approved college processes. Enter your unique code on the Activation page to receive your pass and food tokens without paying again.'
                },
                {
                  q: 'How do prepaid digital food tokens work?',
                  a: 'Your activation code assigns food tokens to your Student Portal. Reserve a meal at any stall or show your QR at the counter for instant vendor verification.'
                },
                {
                  q: 'What if campus internet briefly drops at the entry gate?',
                  a: 'Gate Volunteers use our controlled Offline Fallback manifest to verify pre-activated passes and sync attendance automatically when connectivity resumes.'
                }
              ].map((faq) => (
                <details key={faq.q} className="glass-panel rounded-2xl p-4">
                  <summary className="cursor-pointer font-display text-sm font-semibold text-white">
                    {faq.q}
                  </summary>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{faq.a}</p>
                </details>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                Open Help Desk Ticket
              </button>
              <button
                type="button"
                onClick={() => setLostOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Report Lost / Found Item
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="glass-panel rounded-2xl p-6 space-y-3 border-rose-500/25">
              <h3 className="font-display flex items-center gap-2 text-lg font-bold text-white">
                <ShieldAlert className="h-5 w-5 text-rose-400" aria-hidden="true" />
                Campus Emergency &amp; Lost &amp; Found Board
              </h3>
              <p className="text-xs text-slate-300">
                <PhoneCall className="mr-1.5 inline h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                College Helpline: <strong>{data?.info.college.phone || '+91-967135-6324'}</strong> •
                First Aid Desk: Zone MED-HELP
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto pt-2">
                {lostFoundItems.slice(0, 4).map((lf) => (
                  <div key={lf.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        [{lf.item_type.toUpperCase()}] {lf.title}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                        {lf.status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-400">
                      {lf.location} • Contact: {lf.contact_name} ({lf.contact_phone})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gallery Lightbox Modal */}
      <ModalDialog
        open={Boolean(lightboxItem)}
        onClose={() => setLightboxItem(null)}
        title={lightboxItem?.title || 'Gallery Preview'}
        maxWidthClass="max-w-3xl"
      >
        {lightboxItem && (
          <div className="space-y-4">
            <img
              src={lightboxItem.media_url}
              alt={lightboxItem.title}
              className="w-full rounded-xl border border-white/10"
            />
            <p className="text-sm text-slate-300">{lightboxItem.caption}</p>
          </div>
        )}
      </ModalDialog>

      {/* Help Desk Modal */}
      <ModalDialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Submit Help Desk Ticket">
        <form onSubmit={submitHelpDesk} className="space-y-4">
          {helpStatus && (
            <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-xs text-emerald-200">
              {helpStatus}
            </p>
          )}
          <div>
            <label htmlFor="hd-name" className="mb-1 block text-xs font-medium text-slate-300">
              Your Name
            </label>
            <input
              id="hd-name"
              required
              value={helpForm.requesterName}
              onChange={(e) => setHelpForm({ ...helpForm, requesterName: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="hd-contact" className="mb-1 block text-xs font-medium text-slate-300">
              Phone or Email
            </label>
            <input
              id="hd-contact"
              required
              value={helpForm.requesterContact}
              onChange={(e) => setHelpForm({ ...helpForm, requesterContact: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="hd-subject" className="mb-1 block text-xs font-medium text-slate-300">
              Subject
            </label>
            <input
              id="hd-subject"
              required
              value={helpForm.subject}
              onChange={(e) => setHelpForm({ ...helpForm, subject: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
            />
          </div>
          <div>
            <label htmlFor="hd-msg" className="mb-1 block text-xs font-medium text-slate-300">
              Message
            </label>
            <textarea
              id="hd-msg"
              required
              rows={3}
              value={helpForm.message}
              onChange={(e) => setHelpForm({ ...helpForm, message: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Submit Ticket
          </button>
        </form>
      </ModalDialog>

      {/* Lost & Found Modal */}
      <ModalDialog open={lostOpen} onClose={() => setLostOpen(false)} title="Report Lost or Found Item">
        <form onSubmit={submitLostFound} className="space-y-4">
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <input
                type="radio"
                name="lfType"
                checked={lostForm.itemType === 'lost'}
                onChange={() => setLostForm({ ...lostForm, itemType: 'lost' })}
              />
              Lost Item
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <input
                type="radio"
                name="lfType"
                checked={lostForm.itemType === 'found'}
                onChange={() => setLostForm({ ...lostForm, itemType: 'found' })}
              />
              Found Item
            </label>
          </div>
          <input
            required
            placeholder="Item title (e.g. Black Backpack)"
            value={lostForm.title}
            onChange={(e) => setLostForm({ ...lostForm, title: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <input
            required
            placeholder="Campus location"
            value={lostForm.location}
            onChange={(e) => setLostForm({ ...lostForm, location: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <textarea
            required
            placeholder="Item description"
            value={lostForm.description}
            onChange={(e) => setLostForm({ ...lostForm, description: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-sm text-white"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Your name"
              value={lostForm.contactName}
              onChange={(e) => setLostForm({ ...lostForm, contactName: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
            />
            <input
              required
              placeholder="Phone number"
              value={lostForm.contactPhone}
              onChange={(e) => setLostForm({ ...lostForm, contactPhone: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Post to Lost &amp; Found Board
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
