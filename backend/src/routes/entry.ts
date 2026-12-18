import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../config/db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { verifyQrPayload } from '../services/crypto.js';
import { logAudit } from '../services/audit.js';
import { emitEvent } from '../services/socket.js';

const router = Router();
const gateRoles = ['gate_volunteer', 'super_admin', 'event_coordinator', 'registration_manager'] as const;

const scanSchema = z.object({
  qrOrParticipantId: z.string().min(3),
  accessSlot: z.enum(['day_1', 'day_2', 'star_night']),
  gateName: z.string().min(2).max(80).default('Main Campus Gate')
});

// Gate QR Verification & Check-In with Duplicate Entry Protection
router.post(
  '/scan',
  requireAuth,
  requireRoles(...gateRoles),
  async (req, res, next) => {
    try {
      const input = scanSchema.parse(req.body);
      const raw = input.qrOrParticipantId.trim();

      const qrCheck = verifyQrPayload<{
        type: string;
        passCode?: string;
        participantId?: string;
        studentId?: number;
      }>(raw);

      const result = await withTransaction(async (conn) => {
        let passRows: any[] = [];
        if (qrCheck.valid && qrCheck.data?.participantId) {
          [passRows] = await conn.query<any[]>(
            `SELECT ep.*, s.participant_id, s.department, s.activation_status, u.name AS student_name
             FROM entry_passes ep
             JOIN students s ON s.id = ep.student_id
             JOIN users u ON u.id = s.user_id
             WHERE s.participant_id = ? FOR UPDATE`,
            [qrCheck.data.participantId]
          );
        } else if (raw.includes('.') && !qrCheck.valid) {
          throw new AppError(400, 'Invalid or tampered QR pass signature.');
        } else {
          // Support direct Pass Code or Participant ID lookup by authorized gate volunteer
          const normalized = raw.toUpperCase();
          [passRows] = await conn.query<any[]>(
            `SELECT ep.*, s.participant_id, s.department, s.activation_status, u.name AS student_name
             FROM entry_passes ep
             JOIN students s ON s.id = ep.student_id
             JOIN users u ON u.id = s.user_id
             WHERE s.participant_id = ? OR ep.pass_code = ? FOR UPDATE`,
            [normalized, normalized]
          );
        }

        if (passRows.length === 0) {
          throw new AppError(404, 'Entry pass not found.');
        }

        const pass = passRows[0];
        if (!pass.is_active || pass.activation_status !== 'activated') {
          throw new AppError(403, 'This participant pass is suspended or inactive.');
        }

        // Day-wise access verification
        if (input.accessSlot === 'day_1' && !pass.day1_allowed) {
          throw new AppError(403, 'Pass does not permit Day 1 (13 Feb 2027) entry.');
        }
        if (input.accessSlot === 'day_2' && !pass.day2_allowed) {
          throw new AppError(403, 'Pass does not permit Day 2 (14 Feb 2027) entry.');
        }
        if (input.accessSlot === 'star_night' && !pass.star_night_allowed) {
          throw new AppError(403, 'Pass does not permit Star Night (14 Feb 2027) entry.');
        }

        // Duplicate entry protection per access slot
        const [existingCheckin] = await conn.query<any[]>(
          'SELECT id, checked_in_at, gate_name FROM attendance WHERE student_id = ? AND access_slot = ?',
          [pass.student_id, input.accessSlot]
        );
        if (existingCheckin.length > 0) {
          throw new AppError(
            409,
            `Duplicate entry blocked: ${pass.student_name} (${pass.participant_id}) already checked in for ${input.accessSlot} at ${new Date(
              existingCheckin[0].checked_in_at
            ).toLocaleTimeString()}.`
          );
        }

        // Enforce Star Night crowd capacity if configured
        if (input.accessSlot === 'star_night') {
          const [capSetting] = await conn.query<any[]>(
            `SELECT setting_value FROM fest_settings WHERE setting_key = 'star_night_capacity'`
          );
          const capacity = Number(capSetting[0]?.setting_value || 1500);
          const [curCnt] = await conn.query<any[]>(
            `SELECT COUNT(*) AS cnt FROM attendance WHERE access_slot = 'star_night'`
          );
          if (curCnt[0].cnt >= capacity) {
            throw new AppError(409, `Star Night arena capacity (${capacity}) reached.`);
          }
        }

        const [attRes] = await conn.query<any>(
          `INSERT INTO attendance
            (entry_pass_id, student_id, access_slot, gate_name, scanned_by_user_id, scan_mode)
           VALUES (?, ?, ?, ?, ?, 'online')`,
          [pass.id, pass.student_id, input.accessSlot, input.gateName, req.user!.userId]
        );

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'GATE_CHECKIN',
            entityType: 'attendance',
            entityId: attRes.insertId,
            ipAddress: req.ip,
            metadata: { participantId: pass.participant_id, accessSlot: input.accessSlot }
          },
          conn
        );

        return {
          checkedIn: true,
          attendanceId: attRes.insertId,
          participantId: pass.participant_id,
          studentName: pass.student_name,
          department: pass.department,
          passCategory: pass.pass_category,
          accessSlot: input.accessSlot,
          gateName: input.gateName,
          checkedInAt: new Date().toISOString()
        };
      });

      emitEvent('attendance:updated', result);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Controlled Offline Fallback Manifest: Gate volunteer downloads active pass verification hashes before network drop
router.get(
  '/offline-manifest',
  requireAuth,
  requireRoles(...gateRoles),
  async (_req, res, next) => {
    try {
      const [passes] = await pool.query<any[]>(
        `SELECT ep.id AS entryPassId, ep.pass_code AS passCode, ep.student_id AS studentId,
                ep.qr_payload AS qrPayload, ep.day1_allowed AS day1Allowed,
                ep.day2_allowed AS day2Allowed, ep.star_night_allowed AS starNightAllowed,
                ep.pass_category AS passCategory, ep.is_active AS isActive,
                s.participant_id AS participantId, u.name AS studentName, s.department
         FROM entry_passes ep
         JOIN students s ON s.id = ep.student_id
         JOIN users u ON u.id = s.user_id
         WHERE ep.is_active = 1 AND s.activation_status = 'activated'`
      );
      const [existingAttendance] = await pool.query<any[]>(
        'SELECT student_id AS studentId, access_slot AS accessSlot FROM attendance'
      );
      res.json({
        generatedAt: new Date().toISOString(),
        passes,
        existingAttendance
      });
    } catch (err) {
      next(err);
    }
  }
);

// Sync queued offline gate check-ins once internet returns
router.post(
  '/offline-sync',
  requireAuth,
  requireRoles(...gateRoles),
  async (req, res, next) => {
    try {
      const items = z
        .array(
          z.object({
            clientScanId: z.string().min(3).max(80),
            participantId: z.string().min(3).max(32),
            accessSlot: z.enum(['day_1', 'day_2', 'star_night']),
            gateName: z.string().min(2).max(80),
            checkedInAt: z.string()
          })
        )
        .parse(req.body.scans || []);

      const synced: string[] = [];
      const conflicts: Array<{ clientScanId: string; participantId: string; reason: string }> = [];

      await withTransaction(async (conn) => {
        for (const item of items) {
          const [passRows] = await conn.query<any[]>(
            `SELECT ep.id AS entryPassId, ep.student_id AS studentId, ep.day1_allowed, ep.day2_allowed, ep.star_night_allowed
             FROM entry_passes ep
             JOIN students s ON s.id = ep.student_id
             WHERE s.participant_id = ?`,
            [item.participantId]
          );
          if (passRows.length === 0) {
            conflicts.push({
              clientScanId: item.clientScanId,
              participantId: item.participantId,
              reason: 'Pass not found'
            });
            continue;
          }
          const pass = passRows[0];
          const [dup] = await conn.query<any[]>(
            'SELECT id FROM attendance WHERE student_id = ? AND access_slot = ?',
            [pass.studentId, item.accessSlot]
          );
          if (dup.length > 0) {
            conflicts.push({
              clientScanId: item.clientScanId,
              participantId: item.participantId,
              reason: 'Already checked in for this slot'
            });
            continue;
          }

          const dt = new Date(item.checkedInAt);
          const mysqlDt = Number.isNaN(dt.getTime()) ? new Date() : dt;

          await conn.query(
            `INSERT INTO attendance
              (entry_pass_id, student_id, access_slot, gate_name, scanned_by_user_id, scan_mode, client_scan_id, checked_in_at)
             VALUES (?, ?, ?, ?, ?, 'offline_sync', ?, ?)`,
            [
              pass.entryPassId,
              pass.studentId,
              item.accessSlot,
              item.gateName,
              req.user!.userId,
              item.clientScanId,
              mysqlDt
            ]
          );
          synced.push(item.clientScanId);
        }

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'GATE_OFFLINE_SYNC',
            entityType: 'attendance',
            ipAddress: req.ip,
            metadata: { syncedCount: synced.length, conflictCount: conflicts.length }
          },
          conn
        );
      });

      emitEvent('attendance:updated', { syncedCount: synced.length });
      res.json({ synced, conflicts });
    } catch (err) {
      next(err);
    }
  }
);

// Live Gate Attendance Dashboard
router.get(
  '/dashboard',
  requireAuth,
  requireRoles(...gateRoles),
  async (_req, res, next) => {
    try {
      const [[summary], [recent], [capacityRow]] = await Promise.all([
        pool.query<any[]>(
          `SELECT
             SUM(CASE WHEN access_slot = 'day_1' THEN 1 ELSE 0 END) AS day1_count,
             SUM(CASE WHEN access_slot = 'day_2' THEN 1 ELSE 0 END) AS day2_count,
             SUM(CASE WHEN access_slot = 'star_night' THEN 1 ELSE 0 END) AS star_night_count,
             COUNT(*) AS total_checkins,
             (SELECT COUNT(*) FROM students WHERE activation_status = 'activated') AS total_activated_students
           FROM attendance`
        ),
        pool.query<any[]>(
          `SELECT a.*, s.participant_id, s.department, ep.pass_category, u.name AS student_name,
                  sc.name AS scanned_by_name
           FROM attendance a
           JOIN students s ON s.id = a.student_id
           JOIN users u ON u.id = s.user_id
           JOIN entry_passes ep ON ep.id = a.entry_pass_id
           JOIN users sc ON sc.id = a.scanned_by_user_id
           ORDER BY a.checked_in_at DESC
           LIMIT 100`
        ),
        pool.query<any[]>(
          `SELECT setting_value FROM fest_settings WHERE setting_key = 'star_night_capacity'`
        )
      ]);

      res.json({
        summary: summary[0],
        starNightCapacity: Number(capacityRow[0]?.setting_value || 1500),
        recentCheckins: recent
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
