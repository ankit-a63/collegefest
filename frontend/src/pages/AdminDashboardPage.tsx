import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  KeyRound,
  History,
  ClipboardList,
  Calendar,
  Utensils,
  Store,
  QrCode,
  ShieldCheck,
  UserCheck,
  Music,
  Clock,
  Award,
  Trophy,
  Bell,
  Image,
  IndianRupee,
  FileSpreadsheet,
  FileLock2,
  Settings,
  Download,
  Plus,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/ui/DataTable';
import { ModalDialog } from '../components/ui/ModalDialog';
import { GatePortalPage } from './GatePortalPage';
import { UserRole } from '../types';

type AdminTab =
  | 'overview'
  | 'participants'
  | 'code_generator'
  | 'code_history'
  | 'registrations'
  | 'events'
  | 'food_court'
  | 'vendors'
  | 'qr_scanner'
  | 'gate_attendance'
  | 'volunteers'
  | 'artists'
  | 'schedules'
  | 'sponsors'
  | 'certificates'
  | 'results'
  | 'announcements'
  | 'gallery'
  | 'finance'
  | 'reports'
  | 'audit_logs'
  | 'settings';

const NAV_ITEMS: Array<{
  id: AdminTab;
  label: string;
  icon: React.ComponentType<any>;
  roles: UserRole[];
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, roles: ['super_admin', 'event_coordinator', 'finance_manager', 'registration_manager', 'cultural_team', 'technical_team', 'gate_volunteer'] },
  { id: 'participants', label: 'Participants', icon: Users, roles: ['super_admin', 'registration_manager', 'event_coordinator', 'finance_manager'] },
  { id: 'code_generator', label: 'Unique Code Generator', icon: KeyRound, roles: ['super_admin', 'registration_manager', 'finance_manager'] },
  { id: 'code_history', label: 'Code Activation History', icon: History, roles: ['super_admin', 'registration_manager', 'finance_manager'] },
  { id: 'registrations', label: 'Registration Management', icon: ClipboardList, roles: ['super_admin', 'registration_manager', 'event_coordinator', 'cultural_team', 'technical_team'] },
  { id: 'events', label: 'Event Management', icon: Calendar, roles: ['super_admin', 'event_coordinator', 'cultural_team', 'technical_team'] },
  { id: 'food_court', label: 'Food Court', icon: Utensils, roles: ['super_admin', 'finance_manager'] },
  { id: 'vendors', label: 'Vendor Management', icon: Store, roles: ['super_admin'] },
  { id: 'qr_scanner', label: 'QR Scanner', icon: QrCode, roles: ['super_admin', 'gate_volunteer', 'event_coordinator', 'registration_manager'] },
  { id: 'gate_attendance', label: 'Gate Attendance', icon: ShieldCheck, roles: ['super_admin', 'gate_volunteer', 'event_coordinator', 'registration_manager'] },
  { id: 'volunteers', label: 'Volunteer Management', icon: UserCheck, roles: ['super_admin', 'event_coordinator', 'gate_volunteer'] },
  { id: 'artists', label: 'Artist Management', icon: Music, roles: ['super_admin', 'event_coordinator', 'cultural_team'] },
  { id: 'schedules', label: 'Schedule Management', icon: Clock, roles: ['super_admin', 'event_coordinator', 'cultural_team', 'technical_team'] },
  { id: 'sponsors', label: 'Sponsors', icon: Award, roles: ['super_admin', 'finance_manager'] },
  { id: 'certificates', label: 'Certificates', icon: Award, roles: ['super_admin', 'event_coordinator', 'cultural_team', 'technical_team'] },
  { id: 'results', label: 'Results & Judging', icon: Trophy, roles: ['super_admin', 'event_coordinator', 'cultural_team', 'technical_team'] },
  { id: 'announcements', label: 'Announcements', icon: Bell, roles: ['super_admin', 'event_coordinator', 'registration_manager'] },
  { id: 'gallery', label: 'Gallery', icon: Image, roles: ['super_admin', 'event_coordinator', 'cultural_team'] },
  { id: 'finance', label: 'Finance', icon: IndianRupee, roles: ['super_admin', 'finance_manager'] },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet, roles: ['super_admin', 'finance_manager', 'registration_manager', 'event_coordinator'] },
  { id: 'audit_logs', label: 'Audit Logs', icon: FileLock2, roles: ['super_admin'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['super_admin', 'event_coordinator'] }
];

export function AdminDashboardPage() {
  const { user } = useAuth();
  const allowedTabs = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const [activeTab, setActiveTab] = useState<AdminTab>(allowedTabs[0]?.id || 'overview');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Module datasets
  const [overview, setOverview] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [codeSummary, setCodeSummary] = useState<any>(null);
  const [generatedBatch, setGeneratedBatch] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [foodData, setFoodData] = useState<{ stalls: any[]; items: any[]; reports: any[]; vendors: any[] }>({
    stalls: [],
    items: [],
    reports: [],
    vendors: []
  });
  const [gateDash, setGateDash] = useState<any>(null);
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [artists, setArtists] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [gallery, setGallery] = useState<any[]>([]);
  const [finance, setFinance] = useState<{ transactions: any[]; expenses: any[] }>({
    transactions: [],
    expenses: []
  });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});

  // Forms / Modals
  const [bulkForm, setBulkForm] = useState({
    count: 100,
    batchLabel: 'COLLEGE-BATCH-2027',
    prefix: 'FST27',
    passTier: 'all_access' as 'standard' | 'vip' | 'all_access',
    entitlementTokens: 4
  });
  const [csvImportText, setCsvImportText] = useState('');
  const [assignTarget, setAssignTarget] = useState<any>(null);
  const [assignForm, setAssignForm] = useState({ assignedName: '', assignedPhone: '', assignedEmail: '', paymentReference: '' });

  const [newEventOpen, setNewEventOpen] = useState(false);
  const [newEvent, setNewEvent] = useState({
    title: '',
    category: 'technical' as 'cultural' | 'technical',
    description: '',
    rules: '',
    venue: '',
    eventDay: 'day_1' as 'day_1' | 'day_2',
    startTime: '11:00 AM',
    endTime: '01:00 PM',
    participationType: 'individual' as 'individual' | 'team' | 'both',
    maxParticipants: 80
  });

  const [newAnn, setNewAnn] = useState({
    title: '',
    message: '',
    priority: 'important' as 'normal' | 'important' | 'urgent',
    targetAudience: 'all' as 'all' | 'students' | 'staff' | 'vendors',
    isPinned: true
  });

  const [newCert, setNewCert] = useState({
    studentId: '',
    eventId: '',
    certificateType: 'winner' as 'participation' | 'merit' | 'winner' | 'volunteer',
    title: 'FESTORA 2027 Excellence Award',
    awardPosition: '1st Place'
  });

  const [newStall, setNewStall] = useState({
    name: '',
    code: '',
    cuisineType: '',
    locationZone: 'Central Food Court'
  });

  const [newVendor, setNewVendor] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    stallId: '',
    businessName: ''
  });

  const [newVolunteer, setNewVolunteer] = useState({
    name: '',
    phone: '',
    department: 'Computer Science & Engineering',
    assignedDuty: 'Gate Scanning',
    assignedZone: 'Main Campus Gate',
    shiftLabel: 'Day 1 (09:00 - 15:00)'
  });

  const [newSponsor, setNewSponsor] = useState({
    name: '',
    tier: 'gold' as 'title' | 'platinum' | 'gold' | 'silver' | 'community',
    tagline: '',
    contributionAmount: 25000,
    paymentStatus: 'received' as 'pledged' | 'partial' | 'received'
  });

  const [newTx, setNewTx] = useState({
    receiptReference: '',
    payerName: '',
    payerPhone: '',
    amountInr: 499,
    paymentMode: 'college_counter' as 'offline_cash' | 'college_counter' | 'upi_verified' | 'sponsor_transfer',
    verificationStatus: 'pending' as 'pending' | 'verified' | 'rejected'
  });

  const [newExpense, setNewExpense] = useState({
    title: '',
    category: 'Stage & Production',
    vendorOrPayee: '',
    amountInr: 5000,
    paymentStatus: 'approved' as 'pending' | 'approved' | 'paid',
    incurredOn: '2027-02-13'
  });

  const notify = (type: 'ok' | 'err', text: string) => setToast({ type, text });

  const loadTab = async (tab: AdminTab) => {
    try {
      if (tab === 'overview') {
        const res = await apiRequest<any>('/admin/overview');
        setOverview(res);
      } else if (tab === 'participants') {
        const res = await apiRequest<any>('/admin/participants?limit=100');
        setParticipants(res.participants);
      } else if (tab === 'code_generator') {
        const res = await apiRequest<any>('/activation/admin/codes?limit=100');
        setCodes(res.codes);
        setCodeSummary(res.summary);
      } else if (tab === 'code_history') {
        const res = await apiRequest<any>('/activation/admin/history');
        setHistory(res.history);
      } else if (tab === 'registrations' || tab === 'results') {
        const res = await apiRequest<any>('/admin/registrations');
        setRegistrations(res.registrations);
      } else if (tab === 'events') {
        const res = await apiRequest<any>('/events');
        setEvents(res.events);
      } else if (tab === 'food_court' || tab === 'vendors') {
        const [stRes, repRes] = await Promise.all([
          apiRequest<any>('/food/stalls'),
          apiRequest<any>('/food/admin/reports').catch(() => ({ stallReports: [], vendors: [] }))
        ]);
        setFoodData({
          stalls: stRes.stalls,
          items: stRes.items,
          reports: repRes.stallReports || [],
          vendors: repRes.vendors || []
        });
      } else if (tab === 'gate_attendance') {
        const res = await apiRequest<any>('/entry/dashboard');
        setGateDash(res);
      } else if (tab === 'volunteers') {
        const res = await apiRequest<any>('/admin/volunteers');
        setVolunteers(res.volunteers);
      } else if (tab === 'artists') {
        const res = await apiRequest<any>('/admin/artists');
        setArtists(res.artists);
      } else if (tab === 'schedules' || tab === 'announcements' || tab === 'gallery') {
        const res = await apiRequest<any>('/public/overview');
        setSchedules(res.schedules);
        setAnnouncements(res.announcements);
        setGallery(res.gallery);
      } else if (tab === 'sponsors') {
        const res = await apiRequest<any>('/admin/sponsors');
        setSponsors(res.sponsors);
      } else if (tab === 'certificates') {
        const [certRes, partRes, evRes] = await Promise.all([
          apiRequest<any>('/admin/certificates'),
          apiRequest<any>('/admin/participants?limit=100').catch(() => ({ participants: [] })),
          apiRequest<any>('/events')
        ]);
        setCertificates(certRes.certificates);
        setParticipants(partRes.participants || []);
        setEvents(evRes.events);
      } else if (tab === 'finance') {
        const res = await apiRequest<any>('/admin/finance');
        setFinance({ transactions: res.transactions, expenses: res.expenses });
      } else if (tab === 'audit_logs') {
        const res = await apiRequest<any>('/admin/audit-logs');
        setAuditLogs(res.logs);
      } else if (tab === 'settings') {
        const res = await apiRequest<any>('/admin/settings');
        const map: Record<string, string> = {};
        res.settings.forEach((s: any) => {
          map[s.setting_key] = s.setting_value;
        });
        setSettings(map);
      }
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  useEffect(() => {
    loadTab(activeTab);
  }, [activeTab]);

  const generateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<any>('/activation/admin/generate', {
        method: 'POST',
        body: JSON.stringify(bulkForm)
      });
      setGeneratedBatch(res.codes);
      notify('ok', res.message);
      await loadTab('code_generator');
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const downloadGeneratedCsv = () => {
    const csv = ['code,mask,batch,passTier,tokens']
      .concat(
        generatedBatch.map(
          (c) => `${c.code},${c.mask},${c.batch},${c.passTier},${c.tokens}`
        )
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `generated-codes-${bulkForm.batchLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<any>('/activation/admin/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText: csvImportText })
      });
      setCsvImportText('');
      notify('ok', `CSV imported: ${res.inserted} inserted, ${res.skipped} skipped.`);
      await loadTab('code_generator');
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const updateCodeStatus = async (id: number, status: 'unused' | 'blocked' | 'revoked') => {
    try {
      await apiRequest(`/activation/admin/codes/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      notify('ok', `Code #${id} marked as ${status}.`);
      await loadTab('code_generator');
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const submitAssignCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      await apiRequest(`/activation/admin/codes/${assignTarget.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify(assignForm)
      });
      setAssignTarget(null);
      notify('ok', 'Activation code assigned to participant.');
      await loadTab('code_generator');
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  const evaluateRegistration = async (regId: number, scoreStr: string | null, rankStr: string | null) => {
    try {
      await apiRequest(`/events/registrations/${regId}/evaluate`, {
        method: 'PATCH',
        body: JSON.stringify({
          score: scoreStr ? Number(scoreStr) : null,
          rankPosition: rankStr ? Number(rankStr) : null
        })
      });
      notify('ok', 'Score and rank updated.');
      await loadTab('results');
    } catch (err: any) {
      notify('err', err.message);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2">
          <div className="glass-panel rounded-2xl p-3 space-y-1 sticky top-20 max-h-[82dvh] overflow-y-auto">
            <div className="px-3 py-2 border-b border-white/10 mb-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                {user?.role.replace('_', ' ')}
              </p>
              <p className="text-xs font-bold text-white truncate">{user?.name}</p>
            </div>
            {allowedTabs.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                    active
                      ? 'bg-gradient-to-r from-violet-600/40 to-blue-600/30 text-white border border-violet-400/35'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 xl:col-span-10 space-y-6">
          {toast && (
            <div
              role="status"
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs ${
                toast.type === 'ok'
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                {toast.text}
              </span>
              <button type="button" onClick={() => setToast(null)} className="text-white/70 hover:text-white">
                Dismiss
              </button>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <h1 className="font-display text-3xl font-bold text-white">FESTORA 2027 Command Overview</h1>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Participants', val: overview.kpis.total_participants, color: 'text-white' },
                  { label: 'Activated Codes', val: overview.kpis.activated_codes, color: 'text-emerald-300' },
                  { label: 'Unused Codes', val: overview.kpis.unused_codes, color: 'text-sky-300' },
                  {
                    label: 'Food Tokens (Used/Total)',
                    val: `${overview.kpis.food_tokens_redeemed}/${overview.kpis.food_tokens_assigned}`,
                    color: 'text-amber-300'
                  }
                ].map((k) => (
                  <div key={k.label} className="glass-panel rounded-2xl p-5">
                    <p className="text-xs text-slate-400">{k.label}</p>
                    <p className={`font-display mt-1 text-3xl font-bold ${k.color}`}>{k.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="glass-panel rounded-2xl p-5 space-y-3">
                  <h2 className="font-display text-lg font-bold text-white">Event-Wise Participation</h2>
                  <div className="space-y-2">
                    {overview.eventParticipation.map((ev: any) => (
                      <div key={ev.id} className="space-y-1 text-xs">
                        <div className="flex justify-between text-slate-200">
                          <span>{ev.title}</span>
                          <span>{ev.registered_count}/{ev.max_participants}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                            style={{
                              width: `${Math.min(100, (ev.registered_count / Math.max(1, ev.max_participants)) * 100)}%`
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass-panel rounded-2xl p-5 space-y-4">
                  <h2 className="font-display text-lg font-bold text-white">Stall-Wise &amp; Finance Snapshot</h2>
                  <div className="space-y-2 text-xs">
                    {overview.stallSummary.map((st: any) => (
                      <div key={st.id} className="flex justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                        <span className="text-white font-semibold">{st.name}</span>
                        <span className="text-amber-300">{st.orders_count} orders • {st.tokens_redeemed} redeemed</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-white/10 pt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400">Verified Prepaid Collections</span>
                      <p className="font-display text-lg font-bold text-emerald-300">
                        ₹{Number(overview.financeSummary.verified_collections).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Recorded Expenses</span>
                      <p className="font-display text-lg font-bold text-rose-300">
                        ₹{Number(overview.financeSummary.total_expenses).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. PARTICIPANTS */}
          {activeTab === 'participants' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Activated Participants</h1>
              <DataTable
                caption="Participants Directory"
                rows={participants}
                exportFilename="festora-participants"
                columns={[
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'name', label: 'Name' },
                  { key: 'department', label: 'Department' },
                  { key: 'pass_tier', label: 'Pass Tier' },
                  { key: 'food_token_balance', label: 'Food Tokens' },
                  { key: 'activation_status', label: 'Status' },
                  {
                    key: 'actions',
                    label: 'Actions',
                    render: (r) => (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest('/food/admin/assign-tokens', {
                              method: 'POST',
                              body: JSON.stringify({ studentId: r.id, quantity: 2 })
                            });
                            notify('ok', `Added 2 food tokens to ${r.participant_id}`);
                            loadTab('participants');
                          }}
                          className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
                        >
                          +2 Food Tokens
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = r.activation_status === 'activated' ? 'suspended' : 'activated';
                            await apiRequest(`/admin/participants/${r.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ activationStatus: next })
                            });
                            loadTab('participants');
                          }}
                          className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200"
                        >
                          {r.activation_status === 'activated' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </div>
                    ),
                    exportValue: (r) => r.activation_status
                  }
                ]}
              />
            </div>
          )}

          {/* 3. UNIQUE CODE GENERATOR */}
          {activeTab === 'code_generator' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold text-white">Prepaid Unique Code Generator</h1>
                <button
                  type="button"
                  onClick={() =>
                    downloadProtectedFile('/activation/admin/export-csv', 'festora-codes-export.csv')
                  }
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Export Server CSV
                </button>
              </div>

              {codeSummary && (
                <div className="grid gap-3 sm:grid-cols-5">
                  {[
                    { k: 'Total', v: codeSummary.total_codes },
                    { k: 'Unused', v: codeSummary.unused_codes },
                    { k: 'Used', v: codeSummary.used_codes },
                    { k: 'Blocked', v: codeSummary.blocked_codes },
                    { k: 'Revoked', v: codeSummary.revoked_codes }
                  ].map((s) => (
                    <div key={s.k} className="glass-panel rounded-xl p-3 text-center">
                      <span className="block text-[11px] text-slate-400">{s.k}</span>
                      <span className="font-display text-xl font-bold text-white">{s.v || 0}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-2">
                <form onSubmit={generateCodes} className="glass-panel rounded-2xl p-5 space-y-4">
                  <h2 className="font-display text-lg font-bold text-white">Bulk Generate Codes</h2>
                  <div className="flex flex-wrap gap-2">
                    {[100, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBulkForm({ ...bulkForm, count: preset })}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          bulkForm.count === preset
                            ? 'bg-violet-600 text-white'
                            : 'border border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        {preset} Codes
                      </button>
                    ))}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div>
                      <label className="mb-1 block text-slate-300">Quantity (1–1000)</label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={bulkForm.count}
                        onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })}
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-300">Batch Label</label>
                      <input
                        required
                        value={bulkForm.batchLabel}
                        onChange={(e) => setBulkForm({ ...bulkForm, batchLabel: e.target.value })}
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-300">Pass Tier</label>
                      <select
                        value={bulkForm.passTier}
                        onChange={(e) => setBulkForm({ ...bulkForm, passTier: e.target.value as any })}
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-white"
                      >
                        <option value="standard">Standard</option>
                        <option value="vip">VIP</option>
                        <option value="all_access">All Access</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-300">Food Tokens / Code</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={bulkForm.entitlementTokens}
                        onChange={(e) =>
                          setBulkForm({ ...bulkForm, entitlementTokens: Number(e.target.value) })
                        }
                        className="min-h-10 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-white"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="min-h-11 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-xs font-semibold text-white"
                  >
                    Generate &amp; Hash Codes
                  </button>

                  {generatedBatch.length > 0 && (
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-200">
                          {generatedBatch.length} codes ready (save CSV now!)
                        </span>
                        <button
                          type="button"
                          onClick={downloadGeneratedCsv}
                          className="rounded-lg bg-emerald-500 px-3 py-1 font-bold text-slate-950"
                        >
                          Download Plaintext CSV
                        </button>
                      </div>
                      <p className="font-mono-code text-[11px] text-slate-300">
                        Sample: {generatedBatch.slice(0, 3).map((c) => c.code).join(', ')}
                      </p>
                    </div>
                  )}
                </form>

                <form onSubmit={handleImportCsv} className="glass-panel rounded-2xl p-5 space-y-3">
                  <h2 className="font-display text-lg font-bold text-white">Import Codes via CSV</h2>
                  <p className="text-xs text-slate-400">
                    Header columns: <code className="text-sky-300">code,batch_label,pass_tier,entitlement_tokens,assigned_name,payment_reference</code>
                  </p>
                  <textarea
                    rows={6}
                    value={csvImportText}
                    onChange={(e) => setCsvImportText(e.target.value)}
                    placeholder="code,batch_label,pass_tier,entitlement_tokens,assigned_name,payment_reference&#10;GPB-8811-AA11,DESK-02,standard,3,Riya Sharma,RCPT-501"
                    className="font-mono-code w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-11 w-full rounded-xl bg-sky-600 text-xs font-semibold text-white"
                  >
                    Import &amp; Hash CSV Codes
                  </button>
                </form>
              </div>

              <DataTable
                caption="Activation Codes Registry"
                rows={codes}
                exportFilename="activation-codes-list"
                columns={[
                  { key: 'code_mask', label: 'Code Mask' },
                  { key: 'batch_label', label: 'Batch' },
                  { key: 'pass_tier', label: 'Tier' },
                  { key: 'entitlement_tokens', label: 'Food Tokens' },
                  { key: 'assigned_name', label: 'Assigned To' },
                  { key: 'status', label: 'Status' },
                  {
                    key: 'actions',
                    label: 'Controls',
                    render: (r) =>
                      r.status === 'used' ? (
                        <span className="text-xs text-emerald-300">Used ({r.participant_id})</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(r);
                              setAssignForm({
                                assignedName: r.assigned_name || '',
                                assignedPhone: r.assigned_phone || '',
                                assignedEmail: r.assigned_email || '',
                                paymentReference: r.payment_reference || ''
                              });
                            }}
                            className="rounded bg-indigo-500/20 px-2 py-1 text-[10px] text-indigo-200"
                          >
                            Assign
                          </button>
                          {r.status !== 'unused' && (
                            <button
                              type="button"
                              onClick={() => updateCodeStatus(r.id, 'unused')}
                              className="rounded bg-emerald-500/20 px-2 py-1 text-[10px] text-emerald-200"
                            >
                              Activate
                            </button>
                          )}
                          {r.status !== 'blocked' && (
                            <button
                              type="button"
                              onClick={() => updateCodeStatus(r.id, 'blocked')}
                              className="rounded bg-amber-500/20 px-2 py-1 text-[10px] text-amber-200"
                            >
                              Block
                            </button>
                          )}
                          {r.status !== 'revoked' && (
                            <button
                              type="button"
                              onClick={() => updateCodeStatus(r.id, 'revoked')}
                              className="rounded bg-rose-500/20 px-2 py-1 text-[10px] text-rose-200"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      ),
                    exportValue: (r) => r.status
                  }
                ]}
              />
            </div>
          )}

          {/* 4. CODE ACTIVATION HISTORY */}
          {activeTab === 'code_history' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Code Activation History</h1>
              <DataTable
                caption="Activation History"
                rows={history}
                exportFilename="activation-history"
                columns={[
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'student_name', label: 'Student' },
                  { key: 'code_mask', label: 'Code Mask' },
                  { key: 'batch_label', label: 'Batch' },
                  { key: 'pass_tier', label: 'Tier' },
                  {
                    key: 'activated_at',
                    label: 'Activated At',
                    render: (r) => new Date(r.activated_at).toLocaleString(),
                    exportValue: (r) => r.activated_at
                  }
                ]}
              />
            </div>
          )}

          {/* 5. REGISTRATIONS */}
          {activeTab === 'registrations' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Event Registrations</h1>
              <DataTable
                caption="Event Registrations"
                rows={registrations}
                exportFilename="event-registrations"
                columns={[
                  { key: 'event_title', label: 'Event' },
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'student_name', label: 'Participant' },
                  { key: 'department', label: 'Department' },
                  { key: 'team_name', label: 'Team' },
                  { key: 'registration_status', label: 'Status' }
                ]}
              />
            </div>
          )}

          {/* 6. EVENTS MANAGEMENT */}
          {activeTab === 'events' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-bold text-white">Cultural &amp; Technical Events</h1>
                <button
                  type="button"
                  onClick={() => setNewEventOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" /> Create Event
                </button>
              </div>
              <DataTable
                caption="Events List"
                rows={events}
                exportFilename="festora-events"
                columns={[
                  { key: 'title', label: 'Event Title' },
                  { key: 'category', label: 'Category' },
                  { key: 'event_day', label: 'Day' },
                  { key: 'start_time', label: 'Start' },
                  { key: 'venue', label: 'Venue' },
                  { key: 'registered_count', label: 'Registered' },
                  { key: 'max_participants', label: 'Capacity' }
                ]}
              />
            </div>
          )}

          {/* 7. FOOD COURT */}
          {activeTab === 'food_court' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Food Court &amp; Stall Reports</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/food/admin/stalls', {
                    method: 'POST',
                    body: JSON.stringify(newStall)
                  });
                  setNewStall({ name: '', code: '', cuisineType: '', locationZone: 'Central Food Court' });
                  notify('ok', 'Food stall created.');
                  loadTab('food_court');
                }}
                className="glass-panel rounded-2xl p-5 grid gap-3 sm:grid-cols-5 items-end"
              >
                <input
                  required
                  placeholder="Stall Name"
                  value={newStall.name}
                  onChange={(e) => setNewStall({ ...newStall, name: e.target.value })}
                  className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white"
                />
                <input
                  required
                  placeholder="Code (e.g. STALL-04)"
                  value={newStall.code}
                  onChange={(e) => setNewStall({ ...newStall, code: e.target.value })}
                  className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white"
                />
                <input
                  required
                  placeholder="Cuisine"
                  value={newStall.cuisineType}
                  onChange={(e) => setNewStall({ ...newStall, cuisineType: e.target.value })}
                  className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white"
                />
                <input
                  required
                  placeholder="Location Zone"
                  value={newStall.locationZone}
                  onChange={(e) => setNewStall({ ...newStall, locationZone: e.target.value })}
                  className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white"
                />
                <button type="submit" className="min-h-10 rounded-xl bg-amber-500 text-xs font-bold text-slate-950">
                  Add Stall
                </button>
              </form>

              <DataTable
                caption="Stall Sales & Redemptions"
                rows={foodData.reports}
                exportFilename="stall-redemption-report"
                columns={[
                  { key: 'name', label: 'Stall Name' },
                  { key: 'code', label: 'Code' },
                  { key: 'location_zone', label: 'Zone' },
                  { key: 'total_orders', label: 'Orders' },
                  { key: 'redeemed_tokens', label: 'Tokens Redeemed' }
                ]}
              />
            </div>
          )}

          {/* 8. VENDOR MANAGEMENT */}
          {activeTab === 'vendors' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Vendor Management</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/food/admin/vendors', {
                    method: 'POST',
                    body: JSON.stringify({ ...newVendor, stallId: Number(newVendor.stallId) })
                  });
                  setNewVendor({ name: '', email: '', phone: '', password: '', stallId: '', businessName: '' });
                  notify('ok', 'Vendor login created.');
                  loadTab('vendors');
                }}
                className="glass-panel rounded-2xl p-5 grid gap-3 sm:grid-cols-3"
              >
                <input required placeholder="Owner Name" value={newVendor.name} onChange={(e) => setNewVendor({ ...newVendor, name: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required type="email" placeholder="Login Email" value={newVendor.email} onChange={(e) => setNewVendor({ ...newVendor, email: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Phone" value={newVendor.phone} onChange={(e) => setNewVendor({ ...newVendor, phone: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required type="password" placeholder="Password" value={newVendor.password} onChange={(e) => setNewVendor({ ...newVendor, password: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Business Name" value={newVendor.businessName} onChange={(e) => setNewVendor({ ...newVendor, businessName: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <select required value={newVendor.stallId} onChange={(e) => setNewVendor({ ...newVendor, stallId: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                  <option value="">Select Food Stall...</option>
                  {foodData.stalls.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <button type="submit" className="sm:col-span-3 min-h-10 rounded-xl bg-amber-500 text-xs font-bold text-slate-950">
                  Create Vendor Account
                </button>
              </form>
              <DataTable
                caption="Registered Food Vendors"
                rows={foodData.vendors}
                exportFilename="food-vendors"
                columns={[
                  { key: 'business_name', label: 'Business' },
                  { key: 'name', label: 'Contact Person' },
                  { key: 'email', label: 'Email' },
                  { key: 'stall_name', label: 'Assigned Stall' }
                ]}
              />
            </div>
          )}

          {/* 9. QR SCANNER */}
          {activeTab === 'qr_scanner' && <GatePortalPage />}

          {/* 10. GATE ATTENDANCE */}
          {activeTab === 'gate_attendance' && gateDash && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Live Gate Attendance</h1>
              <DataTable
                caption="Gate Check-In Records"
                rows={gateDash.recentCheckins}
                exportFilename="gate-attendance"
                columns={[
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'student_name', label: 'Student' },
                  { key: 'access_slot', label: 'Access Slot' },
                  { key: 'gate_name', label: 'Gate' },
                  { key: 'scan_mode', label: 'Mode' },
                  { key: 'checked_in_at', label: 'Checked In' }
                ]}
              />
            </div>
          )}

          {/* 11. VOLUNTEERS */}
          {activeTab === 'volunteers' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Volunteer Duty &amp; Attendance</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/volunteers', {
                    method: 'POST',
                    body: JSON.stringify(newVolunteer)
                  });
                  notify('ok', 'Volunteer added.');
                  loadTab('volunteers');
                }}
                className="glass-panel rounded-2xl p-5 grid gap-3 sm:grid-cols-3"
              >
                <input required placeholder="Volunteer Name" value={newVolunteer.name} onChange={(e) => setNewVolunteer({ ...newVolunteer, name: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Phone" value={newVolunteer.phone} onChange={(e) => setNewVolunteer({ ...newVolunteer, phone: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Duty" value={newVolunteer.assignedDuty} onChange={(e) => setNewVolunteer({ ...newVolunteer, assignedDuty: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Zone" value={newVolunteer.assignedZone} onChange={(e) => setNewVolunteer({ ...newVolunteer, assignedZone: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input required placeholder="Shift" value={newVolunteer.shiftLabel} onChange={(e) => setNewVolunteer({ ...newVolunteer, shiftLabel: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <button type="submit" className="min-h-10 rounded-xl bg-violet-600 text-xs font-semibold text-white">
                  Assign Volunteer
                </button>
              </form>
              <DataTable
                caption="Volunteers Roster"
                rows={volunteers}
                exportFilename="volunteers"
                columns={[
                  { key: 'name', label: 'Name' },
                  { key: 'assigned_duty', label: 'Duty' },
                  { key: 'assigned_zone', label: 'Zone' },
                  { key: 'shift_label', label: 'Shift' },
                  { key: 'attendance_status', label: 'Status' },
                  {
                    key: 'mark',
                    label: 'Attendance',
                    render: (r) => (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/admin/volunteers/${r.id}/attendance`, {
                            method: 'PATCH',
                            body: JSON.stringify({ attendanceStatus: 'present' })
                          });
                          loadTab('volunteers');
                        }}
                        className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-200"
                      >
                        Mark Present
                      </button>
                    ),
                    exportValue: (r) => r.attendance_status
                  }
                ]}
              />
            </div>
          )}

          {/* 12. ARTISTS */}
          {activeTab === 'artists' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Star Night Artist Management (14 Feb 2027)</h1>
              <div className="grid gap-4 md:grid-cols-2">
                {artists.map((a) => (
                  <div key={a.id} className="glass-panel rounded-2xl p-5 space-y-3">
                    <h2 className="font-display text-xl font-bold text-white">{a.name}</h2>
                    <p className="text-xs text-fuchsia-300">{a.role_title}</p>
                    <p className="text-xs text-slate-300">{a.bio}</p>
                    <div className="flex gap-2">
                      <input
                        defaultValue={a.slot_label}
                        onBlur={async (e) => {
                          await apiRequest(`/admin/artists/${a.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ slotLabel: e.target.value })
                          });
                          notify('ok', `Updated slot for ${a.name}`);
                        }}
                        className="min-h-10 flex-1 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 13. SCHEDULES */}
          {activeTab === 'schedules' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Schedule Management</h1>
              <DataTable
                caption="Fest Schedules"
                rows={schedules}
                exportFilename="fest-schedule"
                columns={[
                  { key: 'title', label: 'Session' },
                  { key: 'event_day', label: 'Day' },
                  { key: 'start_time', label: 'Start' },
                  { key: 'venue', label: 'Venue' },
                  { key: 'category', label: 'Category' },
                  { key: 'status', label: 'Status' }
                ]}
              />
            </div>
          )}

          {/* 14. SPONSORS */}
          {activeTab === 'sponsors' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Sponsors &amp; Partnerships</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/sponsors', {
                    method: 'POST',
                    body: JSON.stringify(newSponsor)
                  });
                  setNewSponsor({ name: '', tier: 'gold', tagline: '', contributionAmount: 25000, paymentStatus: 'received' });
                  notify('ok', 'Sponsor added.');
                  loadTab('sponsors');
                }}
                className="glass-panel rounded-2xl p-5 grid gap-3 sm:grid-cols-5"
              >
                <input required placeholder="Sponsor Name" value={newSponsor.name} onChange={(e) => setNewSponsor({ ...newSponsor, name: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <select value={newSponsor.tier} onChange={(e) => setNewSponsor({ ...newSponsor, tier: e.target.value as any })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                  <option value="title">Title</option>
                  <option value="platinum">Platinum</option>
                  <option value="gold">Gold</option>
                  <option value="silver">Silver</option>
                </select>
                <input required type="number" placeholder="INR Amount" value={newSponsor.contributionAmount} onChange={(e) => setNewSponsor({ ...newSponsor, contributionAmount: Number(e.target.value) })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <input placeholder="Tagline" value={newSponsor.tagline} onChange={(e) => setNewSponsor({ ...newSponsor, tagline: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <button type="submit" className="min-h-10 rounded-xl bg-amber-500 text-xs font-bold text-slate-950">Add Sponsor</button>
              </form>
              <DataTable
                caption="Sponsors List"
                rows={sponsors}
                exportFilename="sponsors"
                columns={[
                  { key: 'name', label: 'Sponsor' },
                  { key: 'tier', label: 'Tier' },
                  { key: 'contribution_amount', label: 'Contribution (INR)' },
                  { key: 'payment_status', label: 'Payment Status' }
                ]}
              />
            </div>
          )}

          {/* 15. CERTIFICATES */}
          {activeTab === 'certificates' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Automatic PDF Certificate Issuance</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiRequest<{ certificateNumber: string }>('/admin/certificates', {
                    method: 'POST',
                    body: JSON.stringify({
                      studentId: Number(newCert.studentId),
                      eventId: newCert.eventId ? Number(newCert.eventId) : null,
                      certificateType: newCert.certificateType,
                      title: newCert.title,
                      awardPosition: newCert.awardPosition || null
                    })
                  });
                  notify('ok', `Issued certificate ${res.certificateNumber}`);
                  loadTab('certificates');
                }}
                className="glass-panel rounded-2xl p-5 grid gap-3 sm:grid-cols-3"
              >
                <select required value={newCert.studentId} onChange={(e) => setNewCert({ ...newCert, studentId: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                  <option value="">Select Participant...</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>{p.participant_id} — {p.name}</option>
                  ))}
                </select>
                <select value={newCert.eventId} onChange={(e) => setNewCert({ ...newCert, eventId: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                  <option value="">General / All-Fest</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
                <select value={newCert.certificateType} onChange={(e) => setNewCert({ ...newCert, certificateType: e.target.value as any })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                  <option value="participation">Participation</option>
                  <option value="merit">Merit</option>
                  <option value="winner">Winner</option>
                  <option value="volunteer">Volunteer</option>
                </select>
                <input required placeholder="Certificate Title" value={newCert.title} onChange={(e) => setNewCert({ ...newCert, title: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white sm:col-span-2" />
                <input placeholder="Position (e.g. 1st Place)" value={newCert.awardPosition} onChange={(e) => setNewCert({ ...newCert, awardPosition: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white" />
                <button type="submit" className="sm:col-span-3 min-h-10 rounded-xl bg-violet-600 text-xs font-semibold text-white">
                  Issue Digital PDF Certificate
                </button>
              </form>
              <DataTable
                caption="Issued Certificates"
                rows={certificates}
                exportFilename="certificates"
                columns={[
                  { key: 'certificate_number', label: 'Cert #' },
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'student_name', label: 'Student' },
                  { key: 'certificate_type', label: 'Type' },
                  { key: 'title', label: 'Title' },
                  { key: 'award_position', label: 'Position' }
                ]}
              />
            </div>
          )}

          {/* 16. RESULTS & JUDGING */}
          {activeTab === 'results' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Judging Scores &amp; Results</h1>
              <DataTable
                caption="Participant Judging Table"
                rows={registrations}
                exportFilename="event-results"
                columns={[
                  { key: 'event_title', label: 'Event' },
                  { key: 'participant_id', label: 'Participant ID' },
                  { key: 'student_name', label: 'Name' },
                  { key: 'score', label: 'Score' },
                  { key: 'rank_position', label: 'Rank' },
                  {
                    key: 'eval',
                    label: 'Score / Rank',
                    render: (r) => (
                      <button
                        type="button"
                        onClick={() => {
                          const s = window.prompt(`Enter score for ${r.student_name}:`, String(r.score ?? '90'));
                          if (s === null) return;
                          const rk = window.prompt(`Enter rank (optional):`, String(r.rank_position ?? '1'));
                          evaluateRegistration(r.id, s, rk);
                        }}
                        className="rounded-lg bg-indigo-500/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-200"
                      >
                        Set Score
                      </button>
                    ),
                    exportValue: (r) => `${r.score ?? ''} / ${r.rank_position ?? ''}`
                  }
                ]}
              />
            </div>
          )}

          {/* 17. ANNOUNCEMENTS */}
          {activeTab === 'announcements' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">Live Announcements (Socket.IO)</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/announcements', {
                    method: 'POST',
                    body: JSON.stringify(newAnn)
                  });
                  setNewAnn({ title: '', message: '', priority: 'important', targetAudience: 'all', isPinned: true });
                  notify('ok', 'Live announcement broadcast to all connected portals!');
                  loadTab('announcements');
                }}
                className="glass-panel rounded-2xl p-5 space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <input required placeholder="Headline" value={newAnn.title} onChange={(e) => setNewAnn({ ...newAnn, title: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white sm:col-span-2" />
                  <select value={newAnn.priority} onChange={(e) => setNewAnn({ ...newAnn, priority: e.target.value as any })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-xs text-white">
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <textarea required rows={3} placeholder="Announcement details..." value={newAnn.message} onChange={(e) => setNewAnn({ ...newAnn, message: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-xs text-white" />
                <button type="submit" className="min-h-10 rounded-xl bg-fuchsia-600 px-5 text-xs font-semibold text-white">
                  Broadcast Announcement
                </button>
              </form>
              <DataTable
                caption="Published Announcements"
                rows={announcements}
                exportFilename="announcements"
                columns={[
                  { key: 'title', label: 'Title' },
                  { key: 'priority', label: 'Priority' },
                  { key: 'message', label: 'Message' },
                  { key: 'created_at', label: 'Published' }
                ]}
              />
            </div>
          )}

          {/* 18. GALLERY */}
          {activeTab === 'gallery' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Photo &amp; Video Gallery</h1>
              <DataTable
                caption="Gallery Assets"
                rows={gallery}
                exportFilename="gallery"
                columns={[
                  { key: 'title', label: 'Title' },
                  { key: 'category', label: 'Category' },
                  { key: 'media_type', label: 'Type' },
                  { key: 'media_url', label: 'Asset URL' }
                ]}
              />
            </div>
          )}

          {/* 19. FINANCE */}
          {activeTab === 'finance' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-white">
                Prepaid Finance, Verification &amp; Expenses
              </h1>
              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/admin/finance/transactions', {
                      method: 'POST',
                      body: JSON.stringify(newTx)
                    });
                    notify('ok', 'Offline payment record saved.');
                    loadTab('finance');
                  }}
                  className="glass-panel rounded-2xl p-5 space-y-3"
                >
                  <h2 className="font-display text-base font-bold text-white">Record Offline / College Payment</h2>
                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <input required placeholder="Receipt Ref" value={newTx.receiptReference} onChange={(e) => setNewTx({ ...newTx, receiptReference: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <input required placeholder="Payer Name" value={newTx.payerName} onChange={(e) => setNewTx({ ...newTx, payerName: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <input required type="number" placeholder="Amount INR" value={newTx.amountInr} onChange={(e) => setNewTx({ ...newTx, amountInr: Number(e.target.value) })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <select value={newTx.verificationStatus} onChange={(e) => setNewTx({ ...newTx, verificationStatus: e.target.value as any })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white">
                      <option value="pending">Pending Verification</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <button type="submit" className="min-h-10 w-full rounded-xl bg-emerald-600 text-xs font-semibold text-white">
                    Save Payment Record
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/admin/finance/expenses', {
                      method: 'POST',
                      body: JSON.stringify(newExpense)
                    });
                    notify('ok', 'Expense recorded.');
                    loadTab('finance');
                  }}
                  className="glass-panel rounded-2xl p-5 space-y-3"
                >
                  <h2 className="font-display text-base font-bold text-white">Log Event Expense</h2>
                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <input required placeholder="Expense Title" value={newExpense.title} onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <input required placeholder="Payee" value={newExpense.vendorOrPayee} onChange={(e) => setNewExpense({ ...newExpense, vendorOrPayee: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <input required type="number" placeholder="Amount INR" value={newExpense.amountInr} onChange={(e) => setNewExpense({ ...newExpense, amountInr: Number(e.target.value) })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                    <input required type="date" value={newExpense.incurredOn} onChange={(e) => setNewExpense({ ...newExpense, incurredOn: e.target.value })} className="min-h-10 rounded-xl border border-white/15 bg-[#050814] px-3 text-white" />
                  </div>
                  <button type="submit" className="min-h-10 w-full rounded-xl bg-rose-600 text-xs font-semibold text-white">
                    Record Expense
                  </button>
                </form>
              </div>

              <DataTable
                caption="Payment Verification Ledger"
                rows={finance.transactions}
                exportFilename="finance-transactions"
                columns={[
                  { key: 'receipt_reference', label: 'Receipt Ref' },
                  { key: 'payer_name', label: 'Payer' },
                  { key: 'payment_mode', label: 'Mode' },
                  { key: 'amount_inr', label: 'Amount (INR)' },
                  { key: 'verification_status', label: 'Verification' },
                  {
                    key: 'act',
                    label: 'Verify / Refund',
                    render: (r) => (
                      <div className="flex gap-1">
                        {r.verification_status !== 'verified' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/finance/transactions/${r.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ verificationStatus: 'verified' })
                              });
                              loadTab('finance');
                            }}
                            className="rounded bg-emerald-500/20 px-2 py-1 text-[10px] text-emerald-200"
                          >
                            Verify
                          </button>
                        )}
                        {r.verification_status !== 'refunded' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/finance/transactions/${r.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  verificationStatus: 'refunded',
                                  refundAmount: Number(r.amount_inr),
                                  refundReason: 'Admin approved offline refund'
                                })
                              });
                              loadTab('finance');
                            }}
                            className="rounded bg-amber-500/20 px-2 py-1 text-[10px] text-amber-200"
                          >
                            Refund
                          </button>
                        )}
                      </div>
                    ),
                    exportValue: (r) => r.verification_status
                  }
                ]}
              />
            </div>
          )}

          {/* 20. REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Server CSV &amp; PDF Reports</h1>
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  { id: 'participants', title: 'Participants Master Report' },
                  { id: 'finance', title: 'Prepaid Finance & Refunds Report' },
                  { id: 'events', title: 'Event Participation Report' }
                ].map((rep) => (
                  <div key={rep.id} className="glass-panel rounded-2xl p-5 space-y-4">
                    <h2 className="font-display text-lg font-bold text-white">{rep.title}</h2>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadProtectedFile(
                            `/admin/reports/export?type=${rep.id}&format=csv`,
                            `festora-${rep.id}.csv`
                          )
                        }
                        className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white"
                      >
                        Download CSV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadProtectedFile(
                            `/admin/reports/export?type=${rep.id}&format=pdf`,
                            `festora-${rep.id}.pdf`
                          )
                        }
                        className="flex-1 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white"
                      >
                        Download PDF
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 21. AUDIT LOGS */}
          {activeTab === 'audit_logs' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">Security &amp; Action Audit Logs</h1>
              <DataTable
                caption="System Audit Logs"
                rows={auditLogs}
                exportFilename="audit-logs"
                columns={[
                  { key: 'action', label: 'Action' },
                  { key: 'actor_role', label: 'Role' },
                  { key: 'actor_email', label: 'Actor' },
                  { key: 'entity_type', label: 'Entity' },
                  { key: 'entity_id', label: 'ID' },
                  { key: 'created_at', label: 'Timestamp' }
                ]}
              />
            </div>
          )}

          {/* 22. SETTINGS */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-white">FESTORA 2027 Platform Settings</h1>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/settings', {
                    method: 'PUT',
                    body: JSON.stringify(settings)
                  });
                  notify('ok', 'Settings saved.');
                }}
                className="glass-panel rounded-2xl p-6 space-y-4 max-w-2xl"
              >
                {Object.entries(settings).map(([k, v]) => (
                  <div key={k}>
                    <label className="mb-1 block font-mono-code text-xs text-slate-300">{k}</label>
                    <input
                      value={v}
                      onChange={(e) => setSettings({ ...settings, [k]: e.target.value })}
                      className="min-h-10 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
                    />
                  </div>
                ))}
                <button type="submit" className="min-h-11 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white">
                  Save Settings
                </button>
              </form>
            </div>
          )}
        </section>
      </div>

      {/* Assign Code Modal */}
      <ModalDialog
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={`Assign Code ${assignTarget?.code_mask || ''}`}
      >
        <form onSubmit={submitAssignCode} className="space-y-3">
          <input
            required
            placeholder="Participant Full Name"
            value={assignForm.assignedName}
            onChange={(e) => setAssignForm({ ...assignForm, assignedName: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <input
            placeholder="Phone"
            value={assignForm.assignedPhone}
            onChange={(e) => setAssignForm({ ...assignForm, assignedPhone: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <input
            type="email"
            placeholder="Email"
            value={assignForm.assignedEmail}
            onChange={(e) => setAssignForm({ ...assignForm, assignedEmail: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <input
            placeholder="Offline Receipt Reference"
            value={assignForm.paymentReference}
            onChange={(e) => setAssignForm({ ...assignForm, paymentReference: e.target.value })}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          />
          <button type="submit" className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white">
            Save Assignment
          </button>
        </form>
      </ModalDialog>

      {/* Create Event Modal */}
      <ModalDialog open={newEventOpen} onClose={() => setNewEventOpen(false)} title="Create New Fest Event">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest('/events', {
              method: 'POST',
              body: JSON.stringify(newEvent)
            });
            setNewEventOpen(false);
            notify('ok', 'Event created.');
            loadTab('events');
          }}
          className="space-y-3"
        >
          <input required placeholder="Event Title" value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white" />
          <div className="grid grid-cols-2 gap-3">
            <select value={newEvent.category} onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value as any })} className="min-h-11 rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white">
              <option value="cultural">Cultural</option>
              <option value="technical">Technical</option>
            </select>
            <select value={newEvent.eventDay} onChange={(e) => setNewEvent({ ...newEvent, eventDay: e.target.value as any })} className="min-h-11 rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white">
              <option value="day_1">Day 1 (13 Feb)</option>
              <option value="day_2">Day 2 (14 Feb)</option>
            </select>
          </div>
          <input required placeholder="Venue" value={newEvent.venue} onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })} className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white" />
          <textarea required placeholder="Description" value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-sm text-white" />
          <textarea required placeholder="Rules & Guidelines" value={newEvent.rules} onChange={(e) => setNewEvent({ ...newEvent, rules: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#050814] p-3 text-sm text-white" />
          <button type="submit" className="min-h-11 w-full rounded-xl bg-violet-600 text-sm font-semibold text-white">
            Publish Event
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
