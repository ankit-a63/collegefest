import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  User,
  QrCode,
  Calendar,
  Utensils,
  Bell,
  Trophy,
  Award,
  Receipt,
  Download,
  CheckCircle2,
  Plus,
  Minus,
  MessageSquare
} from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { DigitalPassCard } from '../components/ui/DigitalPassCard';
import { FoodItem, FoodStall } from '../types';

export function StudentPortalPage() {
  const [tab, setTab] = useState<
    'pass' | 'events' | 'food' | 'schedule' | 'certificates' | 'profile'
  >('pass');
  const [data, setData] = useState<any>(null);
  const [stalls, setStalls] = useState<FoodStall[]>([]);
  const [menuItems, setMenuItems] = useState<FoodItem[]>([]);
  const [selectedStallId, setSelectedStallId] = useState<number>(0);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [profileForm, setProfileForm] = useState({
    phone: '',
    rollNumber: '',
    department: '',
    yearOfStudy: '',
    city: '',
    emergencyContact: ''
  });
  const [fbForm, setFbForm] = useState({ rating: 5, category: 'Overall Experience', comment: '' });

  const load = async () => {
    const [dash, food] = await Promise.all([
      apiRequest<any>('/student/dashboard'),
      apiRequest<{ stalls: FoodStall[]; items: FoodItem[] }>('/food/stalls')
    ]);
    setData(dash);
    setStalls(food.stalls);
    setMenuItems(food.items);
    if (!selectedStallId && food.stalls.length > 0) {
      setSelectedStallId(food.stalls[0].id);
    }
    setProfileForm({
      phone: dash.profile.phone || '',
      rollNumber: dash.profile.roll_number || '',
      department: dash.profile.department || '',
      yearOfStudy: dash.profile.year_of_study || '',
      city: dash.profile.city || '',
      emergencyContact: dash.profile.emergency_contact || ''
    });
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-400">
        Loading your FESTORA 2027 Student Portal...
      </div>
    );
  }

  const p = data.profile;
  const activeStallItems = menuItems.filter((i) => i.stall_id === selectedStallId);
  const cartItems = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ item: menuItems.find((m) => m.id === Number(id))!, qty }))
    .filter((x) => Boolean(x.item));
  const cartTokens = cartItems.reduce((sum, x) => sum + x.item.token_cost * x.qty, 0);

  const reserveFoodOrder = async () => {
    if (cartItems.length === 0) return;
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ orderNumber: string; totalTokens: number }>(
        '/food/orders/reserve',
        {
          method: 'POST',
          body: JSON.stringify({
            stallId: selectedStallId,
            items: cartItems.map((x) => ({ foodItemId: x.item.id, quantity: x.qty }))
          })
        }
      );
      setCart({});
      setStatusMsg({
        type: 'ok',
        text: `Order ${res.orderNumber} reserved using ${res.totalTokens} prepaid token(s)! Show the QR or Order No. at the stall.`
      });
      await load();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await apiRequest('/student/profile', {
        method: 'PATCH',
        body: JSON.stringify(profileForm)
      });
      setStatusMsg({ type: 'ok', text: 'Profile updated successfully.' });
      await load();
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err.message });
    }
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/community/feedback', {
      method: 'POST',
      body: JSON.stringify({ name: p.name, ...fbForm })
    });
    setFbForm({ rating: 5, category: 'Overall Experience', comment: '' });
    setStatusMsg({ type: 'ok', text: 'Thank you for submitting your fest feedback!' });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-300">
            Student Participant Dashboard • {p.participant_id}
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Welcome, {p.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadProtectedFile(
                '/student/receipt/pdf',
                `FESTORA-2027-Receipt-${p.participant_id}.pdf`
              )
            }
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/15 px-4 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            <Receipt className="h-4 w-4" aria-hidden="true" />
            Download Official Receipt PDF
          </button>
        </div>
      </div>

      {/* Portal Tabs */}
      <nav aria-label="Student portal sections" className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'pass', label: 'QR Pass & Benefits', icon: QrCode },
          { id: 'food', label: `Food Court (${p.food_token_balance} Tokens)`, icon: Utensils },
          { id: 'events', label: `Events (${data.registrations.length})`, icon: Calendar },
          { id: 'schedule', label: 'Schedule & Notices', icon: Bell },
          { id: 'certificates', label: `Results & Certs (${data.certificates.length})`, icon: Award },
          { id: 'profile', label: 'Profile & Feedback', icon: User }
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as any)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                active
                  ? 'bg-violet-600 text-white'
                  : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {statusMsg && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-xs ${
            statusMsg.type === 'ok'
              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {tab === 'pass' && (
        <div className="space-y-6">
          <DigitalPassCard
            participantId={p.participant_id}
            studentName={p.name}
            department={p.department}
            passTier={p.pass_tier}
            qrPayload={p.qr_payload || p.participant_id}
            day1Allowed={Boolean(p.day1_allowed)}
            day2Allowed={Boolean(p.day2_allowed)}
            starNightAllowed={Boolean(p.star_night_allowed)}
            foodTokenBalance={Number(p.food_token_balance)}
          />

          <div className="grid gap-6 md:grid-cols-2">
            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Assigned Entitlements</h2>
              <ul className="space-y-2 text-xs">
                {data.benefits.map((b: any) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-white">{b.title}</p>
                      <p className="text-[11px] text-slate-400">{b.description}</p>
                    </div>
                    <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 font-semibold text-violet-200">
                      {b.quantity_used}/{b.quantity_total}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-white">Gate Attendance &amp; Receipt</h2>
              {data.attendance.length === 0 ? (
                <p className="text-xs text-slate-400">No gate check-ins recorded yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {data.attendance.map((a: any, i: number) => (
                    <li key={i} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold uppercase">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {a.access_slot.replace('_', ' ')}
                      </span>
                      <span className="text-slate-400">
                        {a.gate_name} • {new Date(a.checked_in_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-white/10 pt-3 text-xs text-slate-300">
                {data.transactions.map((t: any) => (
                  <p key={t.id}>
                    Receipt: <strong className="font-mono-code text-sky-300">{t.receipt_reference}</strong> •{' '}
                    Status: <span className="uppercase">{t.verification_status}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'food' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Order using prepaid tokens */}
            <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-white">
                  Reserve Meal with Prepaid Tokens
                </h2>
                <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200">
                  Available Balance: {p.food_token_balance} Tokens
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {stalls.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedStallId(st.id);
                      setCart({});
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      selectedStallId === st.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    {st.name}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {activeStallItems.map((item) => {
                  const qty = cart[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{item.name}</p>
                        <p className="text-slate-400">
                          {item.token_cost} Token(s) • Stock: {item.stock_qty}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] || 0) - 1) }))
                          }
                          aria-label={`Remove ${item.name}`}
                          className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-bold text-white">{qty}</span>
                        <button
                          type="button"
                          disabled={item.stock_qty <= qty}
                          onClick={() =>
                            setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + 1 }))
                          }
                          aria-label={`Add ${item.name}`}
                          className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {cartItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
                  <div className="text-xs text-amber-100">
                    Total Required: <strong>{cartTokens} Token(s)</strong> (Prepaid Entitlement)
                  </div>
                  <button
                    type="button"
                    onClick={reserveFoodOrder}
                    className="rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Generate Food Order Token
                  </button>
                </div>
              )}
            </div>

            {/* Food Tokens & Order History */}
            <div className="lg:col-span-5 space-y-4">
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-lg font-bold text-white">My Digital Food Tokens</h2>
                <div className="grid gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {data.foodTokens.map((tok: any) => (
                    <div
                      key={tok.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3 text-xs"
                    >
                      <div>
                        <p className="font-mono-code font-bold text-white">{tok.token_code}</p>
                        <p className="text-[11px] uppercase text-slate-400">
                          Status:{' '}
                          <span
                            className={
                              tok.status === 'available'
                                ? 'text-emerald-300'
                                : tok.status === 'reserved'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }
                          >
                            {tok.status}
                          </span>
                          {tok.stall_name ? ` • ${tok.stall_name}` : ''}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white p-1.5">
                        <QRCodeSVG value={tok.qr_payload} size={48} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-lg font-bold text-white">Order History</h2>
                {data.foodOrders.length === 0 ? (
                  <p className="text-xs text-slate-400">No food orders placed yet.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.foodOrders.map((ord: any) => (
                      <li key={ord.id} className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-code font-bold text-amber-300">{ord.order_number}</span>
                          <span className="uppercase text-[10px] font-semibold text-slate-300">{ord.status}</span>
                        </div>
                        <p className="text-slate-300">{ord.stall_name} • {ord.total_tokens} token(s)</p>
                        <p className="text-[11px] text-slate-400">
                          {ord.items.map((it: any) => `${it.item_name} ×${it.quantity}`).join(', ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'events' && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">My Registered Events</h2>
            <Link to="/events" className="text-xs font-semibold text-violet-300 hover:underline">
              + Register for More Events
            </Link>
          </div>
          {data.registrations.length === 0 ? (
            <p className="text-sm text-slate-400">You have not registered for any competitions yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.registrations.map((reg: any) => (
                <div key={reg.id} className="rounded-2xl border border-white/10 bg-black/30 p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-fuchsia-300">{reg.category}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 uppercase text-[10px]">
                      {reg.registration_status}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{reg.title}</h3>
                  <p className="text-slate-300">
                    {reg.event_day === 'day_1' ? '13 Feb 2027' : '14 Feb 2027'} • {reg.start_time} • {reg.venue}
                  </p>
                  {reg.team_name && (
                    <p className="text-sky-300">
                      Team: {reg.team_name} (<span className="font-mono-code">{reg.team_code}</span>)
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'schedule' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="glass-panel rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Fest Schedule</h2>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {data.schedules.map((s: any) => (
                <div key={s.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div className="flex justify-between font-semibold text-white">
                    <span>{s.title}</span>
                    <span className="text-sky-300">{s.start_time}</span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    {s.event_day === 'day_1' ? '13 Feb' : '14 Feb'} • {s.venue}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Announcements</h2>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {data.announcements.map((a: any) => (
                <div key={a.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs space-y-1">
                  <p className="font-semibold text-white">{a.title}</p>
                  <p className="text-slate-300">{a.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'certificates' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <Award className="h-5 w-5 text-violet-400" aria-hidden="true" />
              My Certificates (PDF)
            </h2>
            {data.certificates.length === 0 ? (
              <p className="text-xs text-slate-400">Certificates issued by coordinators appear here.</p>
            ) : (
              <div className="space-y-3">
                {data.certificates.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-4 text-xs">
                    <div>
                      <p className="font-bold text-white">{c.title}</p>
                      <p className="text-slate-400">
                        {c.certificate_type.toUpperCase()} {c.award_position ? `• ${c.award_position}` : ''}
                      </p>
                      <p className="font-mono-code text-[10px] text-sky-300">{c.certificate_number}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProtectedFile(
                          `/student/certificates/${c.id}/pdf`,
                          `${c.certificate_number}.pdf`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 font-semibold text-white hover:bg-violet-500"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      PDF
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <Trophy className="h-5 w-5 text-amber-400" aria-hidden="true" />
              Published Event Results
            </h2>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.results.map((r: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div>
                    <p className="font-semibold text-white">{r.event_title}</p>
                    <p className="text-slate-400">{r.participant_name} ({r.participant_id})</p>
                  </div>
                  <span className="font-bold text-amber-300">
                    {r.rank_position ? `#${r.rank_position}` : `${r.score} pts`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={saveProfile} className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Update Permitted Profile Info</h2>
            <div className="grid gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Roll Number</label>
                <input
                  value={profileForm.rollNumber}
                  onChange={(e) => setProfileForm({ ...profileForm, rollNumber: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">City</label>
                <input
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">Emergency Contact</label>
                <input
                  value={profileForm.emergencyContact}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, emergencyContact: e.target.value })
                  }
                  className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Save Profile Changes
            </button>
          </form>

          <form onSubmit={submitFeedback} className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-white">
              <MessageSquare className="h-5 w-5 text-sky-400" aria-hidden="true" />
              FESTORA 2027 Feedback
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={fbForm.category}
                onChange={(e) => setFbForm({ ...fbForm, category: e.target.value })}
                className="min-h-11 rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
              >
                <option>Overall Experience</option>
                <option>Food Court</option>
                <option>Events &amp; Judging</option>
                <option>Star Night</option>
              </select>
              <select
                value={fbForm.rating}
                onChange={(e) => setFbForm({ ...fbForm, rating: Number(e.target.value) })}
                className="min-h-11 rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} / 5 Stars
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={4}
              placeholder="Share your experience or suggestions..."
              value={fbForm.comment}
              onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-sm text-white"
            />
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-sky-600 text-sm font-semibold text-white hover:bg-sky-500"
            >
              Submit Feedback
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
