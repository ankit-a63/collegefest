import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../config/db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/audit.js';
import { generateCertificatePdf, generateReceiptPdf } from '../services/pdf.js';

const router = Router();

router.use(requireAuth, requireRoles('student'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const userId = req.user!.userId;
    const [studentRows] = await pool.query<any[]>(
      `SELECT s.*, u.name, u.email, u.phone,
              ep.pass_code, ep.qr_payload, ep.day1_allowed, ep.day2_allowed,
              ep.star_night_allowed, ep.pass_category, ep.is_active AS pass_active
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN entry_passes ep ON ep.student_id = s.id
       WHERE s.user_id = ?`,
      [userId]
    );
    if (studentRows.length === 0) {
      throw new AppError(404, 'Student profile not found.');
    }
    const student = studentRows[0];
    const studentId = student.id;

    const [
      [benefits],
      [registrations],
      [foodTokens],
      [foodOrders],
      [schedules],
      [announcements],
      [results],
      [certificates],
      [transactions],
      [attendance]
    ] = await Promise.all([
      pool.query<any[]>('SELECT * FROM participant_benefits WHERE student_id = ?', [studentId]),
      pool.query<any[]>(
        `SELECT er.*, e.title, e.category, e.venue, e.event_day, e.start_time, e.end_time,
                t.team_name, t.team_code
         FROM event_registrations er
         JOIN events e ON e.id = er.event_id
         LEFT JOIN teams t ON t.id = er.team_id
         WHERE er.student_id = ?
         ORDER BY er.created_at DESC`,
        [studentId]
      ),
      pool.query<any[]>(
        `SELECT ft.*, fs.name AS stall_name
         FROM food_tokens ft
         LEFT JOIN food_stalls fs ON fs.id = ft.stall_id
         WHERE ft.student_id = ?
         ORDER BY ft.id ASC`,
        [studentId]
      ),
      pool.query<any[]>(
        `SELECT fo.*, fs.name AS stall_name
         FROM food_orders fo
         JOIN food_stalls fs ON fs.id = fo.stall_id
         WHERE fo.student_id = ?
         ORDER BY fo.created_at DESC`,
        [studentId]
      ),
      pool.query<any[]>('SELECT * FROM schedules ORDER BY event_day, id ASC'),
      pool.query<any[]>(
        `SELECT * FROM announcements
         WHERE target_audience IN ('all', 'students')
         ORDER BY is_pinned DESC, created_at DESC
         LIMIT 20`
      ),
      pool.query<any[]>(
        `SELECT e.title AS event_title, e.category, s.participant_id, u.name AS participant_name,
                t.team_name, er.score, er.rank_position
         FROM event_registrations er
         JOIN events e ON e.id = er.event_id
         JOIN students s ON s.id = er.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN teams t ON t.id = er.team_id
         WHERE er.rank_position IS NOT NULL OR er.score IS NOT NULL
         ORDER BY e.id, COALESCE(er.rank_position, 999), er.score DESC`
      ),
      pool.query<any[]>(
        `SELECT c.*, e.title AS event_title
         FROM certificates c
         LEFT JOIN events e ON e.id = c.event_id
         WHERE c.student_id = ?
         ORDER BY c.issued_at DESC`,
        [studentId]
      ),
      pool.query<any[]>(
        'SELECT * FROM transactions WHERE student_id = ? ORDER BY recorded_at DESC',
        [studentId]
      ),
      pool.query<any[]>(
        'SELECT access_slot, gate_name, checked_in_at FROM attendance WHERE student_id = ? ORDER BY checked_in_at DESC',
        [studentId]
      )
    ]);

    // Fetch order items for food orders
    const orderIds = foodOrders.map((o) => o.id);
    let orderItemsMap: Record<number, any[]> = {};
    if (orderIds.length > 0) {
      const [items] = await pool.query<any[]>(
        `SELECT * FROM food_order_items WHERE order_id IN (?)`,
        [orderIds]
      );
      for (const item of items) {
        orderItemsMap[item.order_id] = orderItemsMap[item.order_id] || [];
        orderItemsMap[item.order_id].push(item);
      }
    }

    const ordersWithItems = foodOrders.map((o) => ({
      ...o,
      items: orderItemsMap[o.id] || []
    }));

    res.json({
      profile: student,
      benefits,
      registrations,
      foodTokens,
      foodOrders: ordersWithItems,
      schedules,
      announcements,
      results,
      certificates,
      transactions,
      attendance
    });
  } catch (err) {
    next(err);
  }
});

const profileUpdateSchema = z.object({
  phone: z.string().min(8).max(20).optional(),
  rollNumber: z.string().max(64).optional(),
  department: z.string().min(2).max(120).optional(),
  yearOfStudy: z.string().min(1).max(32).optional(),
  city: z.string().max(80).optional(),
  emergencyContact: z.string().max(32).optional()
});

// Allow students to update permitted profile fields only (never pass_tier, balance, role)
router.patch('/profile', async (req, res, next) => {
  try {
    const input = profileUpdateSchema.parse(req.body);
    const userId = req.user!.userId;

    await withTransaction(async (conn) => {
      if (input.phone !== undefined) {
        await conn.query('UPDATE users SET phone = ? WHERE id = ?', [input.phone, userId]);
      }
      await conn.query(
        `UPDATE students
         SET roll_number = COALESCE(?, roll_number),
             department = COALESCE(?, department),
             year_of_study = COALESCE(?, year_of_study),
             city = COALESCE(?, city),
             emergency_contact = COALESCE(?, emergency_contact)
         WHERE user_id = ?`,
        [
          input.rollNumber ?? null,
          input.department ?? null,
          input.yearOfStudy ?? null,
          input.city ?? null,
          input.emergencyContact ?? null,
          userId
        ]
      );
      await logAudit(
        {
          userId,
          actorRole: 'student',
          action: 'STUDENT_PROFILE_UPDATED',
          entityType: 'student',
          entityId: req.user!.studentId,
          ipAddress: req.ip
        },
        conn
      );
    });

    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

router.get('/certificates/:id/pdf', async (req, res, next) => {
  try {
    const certId = Number(req.params.id);
    const [rows] = await pool.query<any[]>(
      `SELECT c.*, s.participant_id, s.department, s.college_name, u.name AS student_name
       FROM certificates c
       JOIN students s ON s.id = c.student_id
       JOIN users u ON u.id = s.user_id
       WHERE c.id = ? AND s.user_id = ?`,
      [certId, req.user!.userId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'Certificate not found.');
    }
    const c = rows[0];
    const pdf = await generateCertificatePdf({
      certificateNumber: c.certificate_number,
      studentName: c.student_name,
      participantId: c.participant_id,
      department: c.department,
      collegeName: c.college_name,
      title: c.title,
      certificateType: c.certificate_type,
      awardPosition: c.award_position,
      issuedAt: new Date(c.issued_at).toISOString().slice(0, 10)
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${c.certificate_number}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.get('/receipt/pdf', async (req, res, next) => {
  try {
    const [rows] = await pool.query<any[]>(
      `SELECT s.*, u.name, u.email, ep.qr_payload,
              t.receipt_reference, t.payment_mode, t.verification_status, t.amount_inr
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN entry_passes ep ON ep.student_id = s.id
       LEFT JOIN transactions t ON t.student_id = s.id
       WHERE s.user_id = ?
       ORDER BY t.id DESC
       LIMIT 1`,
      [req.user!.userId]
    );
    if (rows.length === 0) throw new AppError(404, 'Participant record not found.');
    const r = rows[0];
    const pdf = await generateReceiptPdf({
      participantId: r.participant_id,
      studentName: r.name,
      email: r.email,
      department: r.department,
      passTier: r.pass_tier,
      receiptReference: r.receipt_reference || `PREPAID-${r.participant_id}`,
      paymentMode: r.payment_mode || 'college_counter',
      verificationStatus: r.verification_status || 'verified',
      amountInr: Number(r.amount_inr || 0),
      foodTokens: Number(r.food_token_balance || 0),
      activatedAt: new Date(r.created_at).toISOString().slice(0, 10),
      qrPayload: r.qr_payload || r.participant_id
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="FESTORA-2027-Receipt-${r.participant_id}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

export default router;
