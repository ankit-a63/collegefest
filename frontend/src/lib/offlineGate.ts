// Controlled offline fallback storage for Gate Volunteers when campus internet drops

const MANIFEST_KEY = 'festora_gate_offline_manifest';
const QUEUE_KEY = 'festora_gate_offline_queue';

export interface OfflinePassRecord {
  entryPassId: number;
  passCode: string;
  studentId: number;
  qrPayload: string;
  day1Allowed: number;
  day2Allowed: number;
  starNightAllowed: number;
  passCategory: string;
  isActive: number;
  participantId: string;
  studentName: string;
  department: string;
}

export interface OfflineManifest {
  generatedAt: string;
  passes: OfflinePassRecord[];
  existingAttendance: Array<{ studentId: number; accessSlot: string }>;
}

export interface QueuedGateScan {
  clientScanId: string;
  participantId: string;
  studentName: string;
  accessSlot: 'day_1' | 'day_2' | 'star_night';
  gateName: string;
  checkedInAt: string;
}

export function saveOfflineManifest(manifest: OfflineManifest): void {
  localStorage.setItem(MANIFEST_KEY, JSON.stringify(manifest));
}

export function loadOfflineManifest(): OfflineManifest | null {
  const raw = localStorage.getItem(MANIFEST_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OfflineManifest;
  } catch {
    return null;
  }
}

export function getOfflineQueue(): QueuedGateScan[] {
  const raw = localStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as QueuedGateScan[];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(queue: QueuedGateScan[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function verifyAndQueueOfflineScan(
  qrOrParticipantId: string,
  accessSlot: 'day_1' | 'day_2' | 'star_night',
  gateName: string
): { ok: boolean; message: string; scan?: QueuedGateScan } {
  const manifest = loadOfflineManifest();
  if (!manifest) {
    return {
      ok: false,
      message: 'No offline manifest cached. Download manifest while online before switching to Offline Fallback.'
    };
  }

  const trimmed = qrOrParticipantId.trim();
  const upper = trimmed.toUpperCase();
  const pass = manifest.passes.find(
    (p) =>
      p.qrPayload === trimmed ||
      p.participantId.toUpperCase() === upper ||
      p.passCode.toUpperCase() === upper
  );

  if (!pass) {
    return { ok: false, message: 'Pass not found in offline verification manifest.' };
  }

  if (accessSlot === 'day_1' && !pass.day1Allowed) {
    return { ok: false, message: 'Pass does not permit Day 1 entry.' };
  }
  if (accessSlot === 'day_2' && !pass.day2Allowed) {
    return { ok: false, message: 'Pass does not permit Day 2 entry.' };
  }
  if (accessSlot === 'star_night' && !pass.starNightAllowed) {
    return { ok: false, message: 'Pass does not permit Star Night entry.' };
  }

  const alreadyOnline = manifest.existingAttendance.some(
    (a) => a.studentId === pass.studentId && a.accessSlot === accessSlot
  );
  const queue = getOfflineQueue();
  const alreadyQueued = queue.some(
    (q) => q.participantId === pass.participantId && q.accessSlot === accessSlot
  );

  if (alreadyOnline || alreadyQueued) {
    return {
      ok: false,
      message: `Duplicate offline entry blocked for ${pass.studentName} (${pass.participantId}) in ${accessSlot}.`
    };
  }

  const scan: QueuedGateScan = {
    clientScanId: `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    participantId: pass.participantId,
    studentName: pass.studentName,
    accessSlot,
    gateName,
    checkedInAt: new Date().toISOString()
  };

  saveOfflineQueue([scan, ...queue]);
  return {
    ok: true,
    message: `OFFLINE CHECK-IN QUEUED: ${pass.studentName} (${pass.participantId})`,
    scan
  };
}
