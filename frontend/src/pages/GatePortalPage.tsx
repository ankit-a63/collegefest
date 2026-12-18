import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Wifi,
  WifiOff,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';
import { QRScannerBox } from '../components/ui/QRScannerBox';
import { DataTable } from '../components/ui/DataTable';
import {
  getOfflineQueue,
  loadOfflineManifest,
  OfflineManifest,
  QueuedGateScan,
  saveOfflineManifest,
  saveOfflineQueue,
  verifyAndQueueOfflineScan
} from '../lib/offlineGate';

export function GatePortalPage() {
  const [accessSlot, setAccessSlot] = useState<'day_1' | 'day_2' | 'star_night'>('day_1');
  const [gateName, setGateName] = useState('Main Campus Gate');
  const [offlineMode, setOfflineMode] = useState(false);
  const [manifest, setManifest] = useState<OfflineManifest | null>(() => loadOfflineManifest());
  const [queue, setQueue] = useState<QueuedGateScan[]>(() => getOfflineQueue());
  const [dash, setDash] = useState<any>(null);
  const [scanResult, setScanResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await apiRequest<any>('/entry/dashboard');
      setDash(res);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadDashboard();
    const socket = getSocket();
    socket.on('attendance:updated', () => loadDashboard());
    return () => {
      socket.off('attendance:updated');
    };
  }, []);

  const downloadManifest = async () => {
    const m = await apiRequest<OfflineManifest>('/entry/offline-manifest');
    saveOfflineManifest(m);
    setManifest(m);
    setScanResult({
      type: 'ok',
      text: `Offline manifest updated (${m.passes.length} active passes cached for fallback).`
    });
  };

  const syncOfflineQueue = async () => {
    if (queue.length === 0) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ synced: string[]; conflicts: any[] }>('/entry/offline-sync', {
        method: 'POST',
        body: JSON.stringify({ scans: queue })
      });
      saveOfflineQueue([]);
      setQueue([]);
      setScanResult({
        type: 'ok',
        text: `Synced ${res.synced.length} offline check-in(s). Conflicts skipped: ${res.conflicts.length}.`
      });
      await loadDashboard();
    } catch (err: any) {
      setScanResult({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async (qrOrParticipantId: string) => {
    setScanResult(null);
    if (offlineMode) {
      const res = verifyAndQueueOfflineScan(qrOrParticipantId, accessSlot, gateName);
      setQueue(getOfflineQueue());
      setScanResult({ type: res.ok ? 'ok' : 'err', text: res.message });
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<any>('/entry/scan', {
        method: 'POST',
        body: JSON.stringify({ qrOrParticipantId, accessSlot, gateName })
      });
      setScanResult({
        type: 'ok',
        text: `ENTRY VERIFIED: ${res.studentName} (${res.participantId}) • ${res.accessSlot.toUpperCase()} at ${res.gateName}`
      });
      await loadDashboard();
    } catch (err: any) {
      setScanResult({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">
            Digital Entry Management &amp; Gate Attendance
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Gate Volunteer Scanner</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadManifest}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3.5 text-xs font-semibold text-indigo-200"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Cache Offline Manifest ({manifest?.passes.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setOfflineMode((o) => !o)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold ${
              offlineMode
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {offlineMode ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {offlineMode ? 'Offline Fallback ACTIVE' : 'Online Live Mode'}
          </button>
          {queue.length > 0 && (
            <button
              type="button"
              onClick={syncOfflineQueue}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-xs font-bold text-slate-950"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Sync {queue.length} Queued
            </button>
          )}
        </div>
      </div>

      {/* Live Visitor Counts */}
      {dash && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-xs text-slate-400">Day 1 Check-Ins (13 Feb)</p>
            <p className="font-display mt-1 text-2xl font-bold text-sky-300">
              {dash.summary.day1_count || 0}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-xs text-slate-400">Day 2 Check-Ins (14 Feb)</p>
            <p className="font-display mt-1 text-2xl font-bold text-indigo-300">
              {dash.summary.day2_count || 0}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-xs text-slate-400">Star Night Arena</p>
            <p className="font-display mt-1 text-2xl font-bold text-fuchsia-300">
              {dash.summary.star_night_count || 0} / {dash.starNightCapacity}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <p className="text-xs text-slate-400">Total Activated Passes</p>
            <p className="font-display mt-1 text-2xl font-bold text-emerald-300">
              {dash.summary.total_activated_students || 0}
            </p>
          </div>
        </div>
      )}

      {/* Scanner Controls */}
      <div className="grid gap-4 sm:grid-cols-2 glass-panel rounded-2xl p-5">
        <div>
          <label htmlFor="gate-slot" className="mb-1 block text-xs font-medium text-slate-300">
            Active Entry Permission Slot
          </label>
          <select
            id="gate-slot"
            value={accessSlot}
            onChange={(e) => setAccessSlot(e.target.value as any)}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          >
            <option value="day_1">Day 1 • 13 February 2027</option>
            <option value="day_2">Day 2 • 14 February 2027</option>
            <option value="star_night">Star Night • 14 February 2027 Evening</option>
          </select>
        </div>
        <div>
          <label htmlFor="gate-name" className="mb-1 block text-xs font-medium text-slate-300">
            Gate / Checkpoint Name
          </label>
          <select
            id="gate-name"
            value={gateName}
            onChange={(e) => setGateName(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-white/15 bg-[#050814] px-3 text-sm text-white"
          >
            <option>Main Campus Gate</option>
            <option>Star Night Arena Gate A</option>
            <option>VIP / Faculty Gate</option>
            <option>Auditorium Checkpoint</option>
          </select>
        </div>
      </div>

      <QRScannerBox
        label="Scan Participant QR Pass"
        placeholder="Scan QR payload or enter Participant ID (e.g. FST27-0001)"
        onScanSubmit={handleScan}
        loading={loading}
      />

      {scanResult && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            scanResult.type === 'ok'
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {scanResult.type === 'ok' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="h-5 w-5 shrink-0" />
          )}
          <span>{scanResult.text}</span>
        </div>
      )}

      {dash && (
        <div className="space-y-3">
          <h2 className="font-display flex items-center gap-2 text-xl font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            Live Check-In Log
          </h2>
          <DataTable
            caption="Gate Check-In Attendance"
            rows={dash.recentCheckins}
            exportFilename="gate-attendance-log"
            columns={[
              { key: 'participant_id', label: 'Participant ID' },
              { key: 'student_name', label: 'Name' },
              { key: 'department', label: 'Department' },
              { key: 'access_slot', label: 'Slot' },
              { key: 'gate_name', label: 'Gate' },
              { key: 'scan_mode', label: 'Mode' },
              {
                key: 'checked_in_at',
                label: 'Timestamp',
                render: (r) => new Date(r.checked_in_at).toLocaleString(),
                exportValue: (r) => r.checked_in_at
              }
            ]}
          />
        </div>
      )}
    </div>
  );
}
