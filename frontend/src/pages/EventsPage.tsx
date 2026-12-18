import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Trophy, Users, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { FestEvent } from '../types';
import { useAuth } from '../context/AuthContext';
import { ModalDialog } from '../components/ui/ModalDialog';

export function EventsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [category, setCategory] = useState<'all' | 'cultural' | 'technical'>(
    (searchParams.get('category') as any) || 'all'
  );
  const [events, setEvents] = useState<FestEvent[]>([]);
  const [leaderboards, setLeaderboards] = useState<any[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<FestEvent | null>(null);
  const [regMode, setRegMode] = useState<'individual' | 'create_team' | 'join_team'>('individual');
  const [teamName, setTeamName] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const [evRes, lbRes] = await Promise.all([
      apiRequest<{ events: FestEvent[] }>('/events'),
      apiRequest<{ leaderboards: any[] }>('/public/leaderboards')
    ]);
    setEvents(evRes.events);
    setLeaderboards(lbRes.leaderboards);
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const visible = events.filter((e) => (category === 'all' ? true : e.category === category));

  const openRegModal = (ev: FestEvent) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'student') {
      setFeedback({ type: 'err', text: 'Only activated student participants can register for events.' });
      return;
    }
    setFeedback(null);
    setRegMode(ev.participation_type === 'team' ? 'create_team' : 'individual');
    setSelectedEvent(ev);
  };

  const submitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ registered: boolean; teamCode?: string }>(
        `/events/${selectedEvent.id}/register`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: regMode,
            teamName: regMode === 'create_team' ? teamName : undefined,
            teamCode: regMode === 'join_team' ? teamCode : undefined
          })
        }
      );
      setFeedback({
        type: 'ok',
        text: res.teamCode
          ? `Registered for ${selectedEvent.title}! Share Team Code: ${res.teamCode}`
          : `Successfully registered for ${selectedEvent.title}!`
      });
      await load();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
            FESTORA 2027 • 13 &amp; 14 February 2027
          </p>
          <h1 className="font-display mt-1 text-4xl font-bold text-white">
            Cultural &amp; Technical Events
          </h1>
        </div>

        <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
          {(['all', 'cultural', 'technical'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCategory(tab)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold capitalize transition ${
                category === tab ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {feedback && !selectedEvent && (
        <div
          role="status"
          className={`rounded-xl border p-4 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((ev) => (
          <article key={ev.id} className="glass-panel flex flex-col justify-between rounded-2xl p-6 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                    ev.category === 'cultural'
                      ? 'bg-fuchsia-500/20 text-fuchsia-200'
                      : 'bg-sky-500/20 text-sky-200'
                  }`}
                >
                  {ev.category}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {ev.event_day === 'day_1' ? '13 Feb' : '14 Feb'} • {ev.start_time}
                </span>
              </div>

              <h2 className="font-display text-2xl font-bold text-white">{ev.title}</h2>
              <p className="text-xs leading-relaxed text-slate-300">{ev.description}</p>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-[11px] text-slate-300 space-y-1">
                <p><strong>Rules:</strong> {ev.rules}</p>
                <p><strong>Venue:</strong> {ev.venue}</p>
                <p><strong>Team Size:</strong> {ev.min_team_size}–{ev.max_team_size}</p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {ev.registered_count ?? 0} / {ev.max_participants}
              </span>
              <button
                type="button"
                onClick={() => openRegModal(ev)}
                className="inline-flex min-h-10 items-center rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Register Now
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Live Leaderboards */}
      <section className="space-y-4">
        <h2 className="font-display flex items-center gap-2 text-2xl font-bold text-white">
          <Trophy className="h-6 w-6 text-amber-400" aria-hidden="true" />
          Live Results &amp; Leaderboards
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {leaderboards.length === 0 ? (
            <p className="text-sm text-slate-400">Scores will appear here once judging begins.</p>
          ) : (
            leaderboards.map((row, idx) => (
              <div key={idx} className="glass-panel rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold uppercase text-amber-300">
                    {row.event_title}
                  </span>
                  <p className="font-display text-base font-bold text-white">{row.participant_name}</p>
                  <p className="text-xs text-slate-400">
                    {row.participant_id} {row.team_name ? `• ${row.team_name}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  {row.rank_position && (
                    <span className="block font-display text-lg font-bold text-amber-300">
                      #{row.rank_position}
                    </span>
                  )}
                  {row.score !== null && (
                    <span className="text-xs text-slate-300">{row.score} pts</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <ModalDialog
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={`Register: ${selectedEvent?.title || ''}`}
      >
        {selectedEvent && (
          <form onSubmit={submitRegistration} className="space-y-4">
            {feedback && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                  feedback.type === 'ok'
                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-slate-300">Participation Mode</legend>
              <div className="flex flex-wrap gap-3">
                {selectedEvent.participation_type !== 'team' && (
                  <label className="flex items-center gap-2 text-sm text-slate-200">
                    <input
                      type="radio"
                      name="regMode"
                      checked={regMode === 'individual'}
                      onChange={() => setRegMode('individual')}
                    />
                    Individual
                  </label>
                )}
                {selectedEvent.participation_type !== 'individual' && (
                  <>
                    <label className="flex items-center gap-2 text-sm text-slate-200">
                      <input
                        type="radio"
                        name="regMode"
                        checked={regMode === 'create_team'}
                        onChange={() => setRegMode('create_team')}
                      />
                      Create Team
                    </label>
                    <label className="flex items-center gap-2 text-sm text-slate-200">
                      <input
                        type="radio"
                        name="regMode"
                        checked={regMode === 'join_team'}
                        onChange={() => setRegMode('join_team')}
                      />
                      Join Existing Team
                    </label>
                  </>
                )}
              </div>
            </fieldset>

            {regMode === 'create_team' && (
              <div>
                <label htmlFor="ev-team-name" className="mb-1 block text-xs text-slate-300">
                  Team Name
                </label>
                <input
                  id="ev-team-name"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
            )}

            {regMode === 'join_team' && (
              <div>
                <label htmlFor="ev-team-code" className="mb-1 block text-xs text-slate-300">
                  Team Code
                </label>
                <input
                  id="ev-team-code"
                  required
                  placeholder="e.g. TM-2-A1B2C3"
                  value={teamCode}
                  onChange={(e) => setTeamCode(e.target.value)}
                  className="font-mono-code min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
            )}

            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Confirm Registration
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
