import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { pool, withTransaction } from '../config/db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/audit.js';
import { emitEvent } from '../services/socket.js';
import { generateSummaryReportPdf } from '../services/pdf.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

const staffRoles = [
  'super_admin',
  'event_coordinator',
  'finance_manager',
  'registration_manager',
  'cultural_team',
  'technical_team',
  'gate_volunteer'
] as const;

// 1. Overview Analytics (real DB aggregations)
router.get(
  '/overview',
  requireAuth,
  requireRoles(...staffRoles),
  async (_req, res, next) => {
    try {
      const [
        [kpis],
        [eventParticipation],
        [dayAttendance],
        [stallSummary],
        [financeSummary]
      ] = await Promise.all([
        pool.query<any[]>(
          `SELECT
             (SELECT COUNT(*) FROM students) AS total_participants,
             (SELECT COUNT(*) FROM activation_codes WHERE status = 'used') AS activated_codes,
             (SELECT COUNT(*) FROM activation_codes WHERE status = 'unused') AS unused_codes,
             (SELECT COUNT(*) FROM food_tokens) AS food_tokens_assigned,
             (SELECT COUNT(*) FROM food_tokens WHERE status = 'redeemed') AS food_tokens_redeemed,
             (SELECT COUNT(*) FROM event_registrations WHERE registration_status != 'withdrawn') AS total_event_registrations,
             (SELECT COUNT(*) FROM volunteers WHERE attendance_status = 'present') AS active_volunteers`
        ),
        pool.query<any[]>(
          `SELECT e.id, e.title, e.category, e.max_participants,
                  COUNT(er.id) AS registered_count
           FROM events e
           LEFT JOIN event_registrations er ON er.event_id = e.id AND er.registration_status != 'withdrawn'
           GROUP BY e.id
           ORDER BY registered_count DESC`
        ),
        pool.query<any[]>(
          `SELECT access_slot, COUNT(*) AS count
           FROM attendance
           GROUP BY access_slot`
        ),
        pool.query<any[]>(
          `SELECT fs.id, fs.name,
                  COUNT(DISTINCT fo.id) AS orders_count,
                  COUNT(DISTINCT tr.id) AS tokens_redeemed
           FROM food_stalls fs
           LEFT JOIN food_orders fo ON fo.stall_id = fs.id
           LEFT JOIN token_redemptions tr ON tr.stall_id = fs.id
           GROUP BY fs.id`
        ),
        pool.query<any[]>(
          `SELECT
             COALESCE((SELECT SUM(amount_inr) FROM transactions WHERE verification_status = 'verified'), 0) AS verified_collections,
             COALESCE((SELECT SUM(refund_amount) FROM transactions WHERE verification_status = 'refunded'), 0) AS total_refunds,
             COALESCE((SELECT SUM(contribution_amount) FROM sponsors WHERE payment_status IN ('partial','received')), 0) AS sponsor_inflow,
             COALESCE((SELECT SUM(amount_inr) FROM expenses WHERE payment_status IN ('approved','paid')), 0) AS total_expenses`
        )
      ]);

      res.json({
        kpis: kpis[0],
        eventParticipation,
        dayAttendance,
        stallSummary,
        financeSummary: financeSummary[0]
      });
    } catch (err) {
      next(err);
    }
  }
);

// 2. Participants Management
router.get(
  '/participants',
  requireAuth,
  requireRoles('super_admin', 'registration_manager', 'event_coordinator', 'finance_manager'),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
      const offset = (page - 1) * limit;

      const where = search
        ? 'WHERE (s.participant_id LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR s.department LIKE ?)'
        : '';
      const like = `%${search}%`;
      const params = search ? [like, like, like, like] : [];

      const [cnt] = await pool.query<any[]>(
        `SELECT COUNT(*) AS total FROM students s JOIN users u ON u.id = s.user_id ${where}`,
        params
      );
      const [rows] = await pool.query<any[]>(
        `SELECT s.*, u.name, u.email, u.phone, ep.pass_code, ep.pass_category, ep.is_active AS pass_active
         FROM students s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN entry_passes ep ON ep.student_id = s.id
         ${where}
         ORDER BY s.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      res.json({ participants: rows, pagination: { page, limit, total: cnt[0].total } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/participants/:id/status',
  requireAuth,
  requireRoles('super_admin', 'registration_manager'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { activationStatus } = z
        .object({ activationStatus: z.enum(['activated', 'suspended']) })
        .parse(req.body);
      await withTransaction(async (conn) => {
        await conn.query('UPDATE students SET activation_status = ? WHERE id = ?', [
          activationStatus,
          id
        ]);
        await conn.query('UPDATE entry_passes SET is_active = ? WHERE student_id = ?', [
          activationStatus === 'activated' ? 1 : 0,
          id
        ]);
        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: `PARTICIPANT_${activationStatus.toUpperCase()}`,
            entityType: 'student',
            entityId: id,
            ipAddress: req.ip
          },
          conn
        );
      });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// 3. All Registrations Management
router.get(
  '/registrations',
  requireAuth,
  requireRoles('super_admin', 'registration_manager', 'event_coordinator', 'cultural_team', 'technical_team'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>(
        `SELECT er.*, e.title AS event_title, e.category, s.participant_id, s.department,
                u.name AS student_name, u.email, t.team_name, t.team_code
         FROM event_registrations er
         JOIN events e ON e.id = er.event_id
         JOIN students s ON s.id = er.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN teams t ON t.id = er.team_id
         ORDER BY er.created_at DESC
         LIMIT 300`
      );
      res.json({ registrations: rows });
    } catch (err) {
      next(err);
    }
  }
);

// 4. Volunteers Management
router.get(
  '/volunteers',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'gate_volunteer'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>('SELECT * FROM volunteers ORDER BY id DESC');
      res.json({ volunteers: rows });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/volunteers',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(120),
          phone: z.string().min(8).max(24),
          department: z.string().min(2).max(100),
          assignedDuty: z.string().min(2).max(120),
          assignedZone: z.string().min(2).max(100),
          shiftLabel: z.string().min(2).max(80)
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO volunteers (name, phone, department, assigned_duty, assigned_zone, shift_label, attendance_status)
         VALUES (?, ?, ?, ?, ?, ?, 'scheduled')`,
        [data.name, data.phone, data.department, data.assignedDuty, data.assignedZone, data.shiftLabel]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/volunteers/:id/attendance',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'gate_volunteer'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { attendanceStatus } = z
        .object({ attendanceStatus: z.enum(['scheduled', 'present', 'absent', 'relieved']) })
        .parse(req.body);
      await pool.query(
        `UPDATE volunteers
         SET attendance_status = ?,
             checked_in_at = CASE WHEN ? = 'present' THEN COALESCE(checked_in_at, NOW()) ELSE checked_in_at END
         WHERE id = ?`,
        [attendanceStatus, attendanceStatus, id]
      );
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// 5. Artists Management (Star Night)
router.get(
  '/artists',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'cultural_team'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>('SELECT * FROM artists ORDER BY id ASC');
      res.json({ artists: rows });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/artists',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(120),
          roleTitle: z.string().min(2).max(120),
          performanceDate: z.string().default('14 February 2027'),
          stageName: z.string().default('Main Star Night Arena'),
          slotLabel: z.string().min(2).max(80),
          statusNote: z.string().max(255).optional().default(''),
          bio: z.string().min(5)
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO artists (name, role_title, performance_date, stage_name, slot_label, status_note, bio, is_featured)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [data.name, data.roleTitle, data.performanceDate, data.stageName, data.slotLabel, data.statusNote, data.bio]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/artists/:id',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = z
        .object({
          name: z.string().min(2).max(120).optional(),
          roleTitle: z.string().optional(),
          slotLabel: z.string().optional(),
          statusNote: z.string().optional(),
          bio: z.string().optional()
        })
        .parse(req.body);
      await pool.query(
        `UPDATE artists
         SET name = COALESCE(?, name),
             role_title = COALESCE(?, role_title),
             slot_label = COALESCE(?, slot_label),
             status_note = COALESCE(?, status_note),
             bio = COALESCE(?, bio)
         WHERE id = ?`,
        [data.name ?? null, data.roleTitle ?? null, data.slotLabel ?? null, data.statusNote ?? null, data.bio ?? null, id]
      );
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// 6. Schedule Management
router.post(
  '/schedules',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'cultural_team', 'technical_team'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(2).max(160),
          category: z.enum(['cultural', 'technical', 'star_night', 'general']),
          eventDay: z.enum(['day_1', 'day_2']),
          startTime: z.string().min(2).max(32),
          endTime: z.string().min(2).max(32),
          venue: z.string().min(2).max(140),
          speakerOrArtist: z.string().max(140).optional().default(''),
          description: z.string().optional().default(''),
          status: z.enum(['scheduled', 'live', 'completed', 'tbd']).default('scheduled')
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO schedules (title, category, event_day, start_time, end_time, venue, speaker_or_artist, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [data.title, data.category, data.eventDay, data.startTime, data.endTime, data.venue, data.speakerOrArtist, data.description, data.status]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/schedules/:id',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (req, res, next) => {
    try {
      await pool.query('DELETE FROM schedules WHERE id = ?', [Number(req.params.id)]);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

// 7. Sponsors Management
router.get(
  '/sponsors',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>('SELECT * FROM sponsors ORDER BY display_order ASC, id DESC');
      res.json({ sponsors: rows });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sponsors',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(140),
          tier: z.enum(['title', 'platinum', 'gold', 'silver', 'community']),
          tagline: z.string().max(200).optional().default(''),
          websiteUrl: z.string().max(255).optional().default(''),
          contributionAmount: z.number().min(0).default(0),
          paymentStatus: z.enum(['pledged', 'partial', 'received']).default('pledged')
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO sponsors (name, tier, tagline, website_url, contribution_amount, payment_status, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [data.name, data.tier, data.tagline, data.websiteUrl || null, data.contributionAmount, data.paymentStatus]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

// 8. Certificates Issuance
router.get(
  '/certificates',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'cultural_team', 'technical_team'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>(
        `SELECT c.*, s.participant_id, u.name AS student_name, e.title AS event_title
         FROM certificates c
         JOIN students s ON s.id = c.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN events e ON e.id = c.event_id
         ORDER BY c.issued_at DESC`
      );
      res.json({ certificates: rows });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/certificates',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'cultural_team', 'technical_team'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          studentId: z.number().int().positive(),
          eventId: z.number().int().positive().nullable().optional(),
          certificateType: z.enum(['participation', 'merit', 'winner', 'volunteer']),
          title: z.string().min(3).max(180),
          awardPosition: z.string().max(60).nullable().optional()
        })
        .parse(req.body);

      const certNumber = `CERT-FST27-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const [r] = await pool.query<any>(
        `INSERT INTO certificates (certificate_number, student_id, event_id, certificate_type, title, award_position, issued_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          certNumber,
          data.studentId,
          data.eventId ?? null,
          data.certificateType,
          data.title,
          data.awardPosition ?? null,
          req.user!.userId
        ]
      );

      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'CERTIFICATE_ISSUED',
        entityType: 'certificate',
        entityId: r.insertId,
        ipAddress: req.ip,
        metadata: { certNumber, studentId: data.studentId }
      });

      res.status(201).json({ id: r.insertId, certificateNumber: certNumber });
    } catch (err) {
      next(err);
    }
  }
);

// 9. Announcements
router.post(
  '/announcements',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'registration_manager'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(3).max(180),
          message: z.string().min(5),
          priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
          targetAudience: z.enum(['all', 'students', 'staff', 'vendors']).default('all'),
          isPinned: z.boolean().default(false)
        })
        .parse(req.body);

      const [r] = await pool.query<any>(
        `INSERT INTO announcements (title, message, priority, target_audience, created_by, is_pinned)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [data.title, data.message, data.priority, data.targetAudience, req.user!.userId, data.isPinned ? 1 : 0]
      );

      const announcement = {
        id: r.insertId,
        ...data,
        created_at: new Date().toISOString()
      };
      emitEvent('announcement:new', announcement);
      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  }
);

// 10. Gallery Management
router.post(
  '/gallery',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator', 'cultural_team'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(2).max(140),
          mediaType: z.enum(['photo', 'video']).default('photo'),
          category: z.string().min(2).max(60),
          mediaUrl: z.string().min(3).max(500),
          caption: z.string().max(255).optional().default('')
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO gallery_items (title, media_type, category, media_url, caption, is_published)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [data.title, data.mediaType, data.category, data.mediaUrl, data.caption]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

// 11. Finance Management (Prepaid verification, CSV import, refunds, expenses)
router.get(
  '/finance',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (_req, res, next) => {
    try {
      const [[transactions], [expenses], [sponsors]] = await Promise.all([
        pool.query<any[]>(
          `SELECT t.*, s.participant_id, u.name AS verified_by_name
           FROM transactions t
           LEFT JOIN students s ON s.id = t.student_id
           LEFT JOIN users u ON u.id = t.verified_by
           ORDER BY t.recorded_at DESC
           LIMIT 300`
        ),
        pool.query<any[]>('SELECT * FROM expenses ORDER BY incurred_on DESC, id DESC'),
        pool.query<any[]>('SELECT * FROM sponsors ORDER BY id DESC')
      ]);
      res.json({ transactions, expenses, sponsors });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/finance/transactions',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          receiptReference: z.string().min(3).max(64),
          payerName: z.string().min(2).max(120),
          payerPhone: z.string().max(24).optional().default(''),
          amountInr: z.number().min(0),
          paymentMode: z.enum(['offline_cash', 'college_counter', 'upi_verified', 'sponsor_transfer']),
          verificationStatus: z.enum(['pending', 'verified', 'rejected']).default('pending'),
          notes: z.string().max(255).optional().default('')
        })
        .parse(req.body);

      const [r] = await pool.query<any>(
        `INSERT INTO transactions
          (receipt_reference, payer_name, payer_phone, amount_inr, payment_mode, verification_status, verified_by, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.receiptReference,
          data.payerName,
          data.payerPhone || null,
          data.amountInr,
          data.paymentMode,
          data.verificationStatus,
          data.verificationStatus === 'verified' ? req.user!.userId : null,
          data.notes
        ]
      );
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'FINANCE_TX_RECORDED',
        entityType: 'transaction',
        entityId: r.insertId,
        ipAddress: req.ip
      });
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/finance/transactions/import-csv',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      const csvText = req.file ? req.file.buffer.toString('utf8') : String(req.body.csvText || '');
      if (!csvText.trim()) throw new AppError(400, 'CSV content required.');
      const rows = parse(csvText, { columns: true, skip_empty_lines: true, trim: true }) as Array<
        Record<string, string>
      >;
      let imported = 0;
      for (const row of rows) {
        const ref = row.receipt_reference || row.receipt || '';
        const name = row.payer_name || row.name || '';
        if (!ref || !name) continue;
        const status = row.verification_status === 'verified' ? 'verified' : 'pending';
        await pool.query(
          `INSERT IGNORE INTO transactions
            (receipt_reference, payer_name, payer_phone, amount_inr, payment_mode, verification_status, verified_by, notes)
           VALUES (?, ?, ?, ?, 'college_counter', ?, ?, ?)`,
          [
            ref,
            name,
            row.payer_phone || row.phone || null,
            Number(row.amount_inr || row.amount || 0),
            status,
            status === 'verified' ? req.user!.userId : null,
            row.notes || 'Imported via Finance CSV'
          ]
        );
        imported++;
      }
      res.json({ imported });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/finance/transactions/:id',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = z
        .object({
          verificationStatus: z.enum(['pending', 'verified', 'rejected', 'refunded']),
          refundAmount: z.number().min(0).optional(),
          refundReason: z.string().max(255).optional()
        })
        .parse(req.body);

      await pool.query(
        `UPDATE transactions
         SET verification_status = ?,
             verified_by = ?,
             refund_amount = COALESCE(?, refund_amount),
             refund_reason = COALESCE(?, refund_reason)
         WHERE id = ?`,
        [
          data.verificationStatus,
          req.user!.userId,
          data.refundAmount ?? null,
          data.refundReason ?? null,
          id
        ]
      );
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: `FINANCE_TX_${data.verificationStatus.toUpperCase()}`,
        entityType: 'transaction',
        entityId: id,
        ipAddress: req.ip
      });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/finance/expenses',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(2).max(160),
          category: z.string().min(2).max(80),
          vendorOrPayee: z.string().min(2).max(140),
          amountInr: z.number().positive(),
          paymentStatus: z.enum(['pending', 'approved', 'paid']).default('pending'),
          billReference: z.string().max(80).optional().default(''),
          incurredOn: z.string(),
          notes: z.string().max(255).optional().default('')
        })
        .parse(req.body);
      const [r] = await pool.query<any>(
        `INSERT INTO expenses (title, category, vendor_or_payee, amount_inr, payment_status, bill_reference, recorded_by, incurred_on, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.title,
          data.category,
          data.vendorOrPayee,
          data.amountInr,
          data.paymentStatus,
          data.billReference || null,
          req.user!.userId,
          data.incurredOn,
          data.notes
        ]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

// 12. Reports Export (CSV & PDF)
router.get(
  '/reports/export',
  requireAuth,
  requireRoles('super_admin', 'finance_manager', 'registration_manager', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const type = String(req.query.type || 'participants');
      const format = String(req.query.format || 'csv');

      let title = 'FESTORA 2027 Report';
      let columns: string[] = [];
      let rows: Array<Array<string | number>> = [];

      if (type === 'participants') {
        title = 'FESTORA 2027 — Activated Participants Report';
        columns = ['Participant ID', 'Name', 'Department', 'Year', 'Pass Tier', 'Food Tokens', 'Status'];
        const [data] = await pool.query<any[]>(
          `SELECT s.participant_id, u.name, s.department, s.year_of_study, s.pass_tier, s.food_token_balance, s.activation_status
           FROM students s JOIN users u ON u.id = s.user_id ORDER BY s.id ASC`
        );
        rows = data.map((d) => [
          d.participant_id,
          d.name,
          d.department,
          d.year_of_study,
          d.pass_tier,
          d.food_token_balance,
          d.activation_status
        ]);
      } else if (type === 'finance') {
        title = 'FESTORA 2027 — Prepaid Finance & Verification Report';
        columns = ['Receipt Ref', 'Payer', 'Mode', 'Amount INR', 'Status', 'Refund INR'];
        const [data] = await pool.query<any[]>(
          `SELECT receipt_reference, payer_name, payment_mode, amount_inr, verification_status, refund_amount FROM transactions ORDER BY id DESC`
        );
        rows = data.map((d) => [
          d.receipt_reference,
          d.payer_name,
          d.payment_mode,
          Number(d.amount_inr).toFixed(2),
          d.verification_status,
          Number(d.refund_amount).toFixed(2)
        ]);
      } else {
        title = 'FESTORA 2027 — Event Participation Report';
        columns = ['Event', 'Category', 'Day', 'Venue', 'Registered', 'Capacity'];
        const [data] = await pool.query<any[]>(
          `SELECT e.title, e.category, e.event_day, e.venue,
                  COUNT(er.id) AS reg_cnt, e.max_participants
           FROM events e
           LEFT JOIN event_registrations er ON er.event_id = e.id AND er.registration_status != 'withdrawn'
           GROUP BY e.id`
        );
        rows = data.map((d) => [
          d.title,
          d.category,
          d.event_day,
          d.venue,
          d.reg_cnt,
          d.max_participants
        ]);
      }

      if (format === 'pdf') {
        const pdf = await generateSummaryReportPdf(
          title,
          `Government Polytechnic Bansdeeh, Ballia • Generated ${new Date().toISOString()}`,
          columns,
          rows
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="festora-${type}-report.pdf"`);
        res.send(pdf);
        return;
      }

      const csv = stringify([columns, ...rows]);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="festora-${type}-report.csv"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

// 13. Audit Logs & Settings
router.get(
  '/audit-logs',
  requireAuth,
  requireRoles('super_admin'),
  async (_req, res, next) => {
    try {
      const [logs] = await pool.query<any[]>(
        `SELECT a.*, u.name AS actor_name, u.email AS actor_email
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC
         LIMIT 250`
      );
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/settings',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>('SELECT * FROM fest_settings ORDER BY setting_key');
      res.json({ settings: rows });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/settings',
  requireAuth,
  requireRoles('super_admin'),
  async (req, res, next) => {
    try {
      const updates = z.record(z.string()).parse(req.body);
      for (const [k, v] of Object.entries(updates)) {
        await pool.query(
          `INSERT INTO fest_settings (setting_key, setting_value, updated_by)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
          [k, v, req.user!.userId]
        );
      }
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'SETTINGS_UPDATED',
        entityType: 'fest_settings',
        ipAddress: req.ip,
        metadata: updates
      });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
