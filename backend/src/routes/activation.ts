import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { pool, withTransaction } from '../config/db.js';
import { activationVerifyLimiter } from '../middleware/rateLimit.js';
import { requireAuth, requireRoles, signAuthToken } from '../middleware/auth.js';
import {
  generatePlainActivationCode,
  hashActivationCode,
  hashPassword,
  hashToken,
  maskActivationCode,
  normalizeCode,
  signQrPayload
} from '../services/crypto.js';
import { logAudit } from '../services/audit.js';
import { AppError } from '../middleware/errorHandler.js';
import { emitEvent } from '../services/socket.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

const verifySchema = z.object({
  code: z.string().min(3).max(64)
});

const completeSchema = z.object({
  code: z.string().min(3).max(64),
  name: z.string().min(2).max(120),
  email: z.string().email().max(160),
  phone: z.string().min(8).max(20),
  password: z.string().min(6).max(100),
  rollNumber: z.string().max(64).optional().default(''),
  collegeName: z.string().min(2).max(180).optional().default('Government Polytechnic Bansdeeh, Ballia'),
  department: z.string().min(2).max(120),
  yearOfStudy: z.string().min(1).max(32),
  city: z.string().max(80).optional().default('Ballia'),
  emergencyContact: z.string().max(32).optional().default('')
});

// Public Step 1-4: Verify activation code without exposing hash or internal fields
router.post('/verify', activationVerifyLimiter, async (req, res, next) => {
  try {
    const { code } = verifySchema.parse(req.body);
    const codeHash = hashActivationCode(code);

    const [rows] = await pool.query<any[]>(
      `SELECT id, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json,
              day1_access, day2_access, star_night_access, status, assigned_name,
              assigned_email, payment_reference, payment_verified, expires_at
       FROM activation_codes
       WHERE code_hash = ?`,
      [codeHash]
    );

    if (rows.length === 0) {
      await logAudit({
        action: 'CODE_VERIFY_INVALID',
        entityType: 'activation_code',
        ipAddress: req.ip,
        metadata: { codeMaskAttempt: maskActivationCode(code) }
      });
      throw new AppError(404, 'Invalid activation code. Please check your college-issued pass slip.');
    }

    const row = rows[0];
    if (row.status === 'used') {
      throw new AppError(409, 'This activation code has already been used. Duplicate activation is blocked.');
    }
    if (row.status === 'blocked' || row.status === 'revoked') {
      throw new AppError(403, `This activation code has been ${row.status} by Fest Administration.`);
    }
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
      throw new AppError(410, 'This activation code has expired.');
    }

    let benefits: unknown[] = [];
    try {
      benefits = JSON.parse(row.benefits_json);
    } catch {
      benefits = [];
    }

    await logAudit({
      action: 'CODE_VERIFY_SUCCESS',
      entityType: 'activation_code',
      entityId: row.id,
      ipAddress: req.ip
    });

    res.json({
      valid: true,
      codeInfo: {
        codeMask: row.code_mask,
        batchLabel: row.batch_label,
        passTier: row.pass_tier,
        entitlementTokens: row.entitlement_tokens,
        benefits,
        day1Access: Boolean(row.day1_access),
        day2Access: Boolean(row.day2_access),
        starNightAccess: Boolean(row.star_night_access),
        assignedName: row.assigned_name,
        assignedEmail: row.assigned_email,
        paymentReference: row.payment_reference,
        paymentVerified: Boolean(row.payment_verified)
      }
    });
  } catch (err) {
    next(err);
  }
});

// Public Step 5-9: Complete participant activation atomically (no repayment asked!)
router.post('/complete', activationVerifyLimiter, async (req, res, next) => {
  try {
    const input = completeSchema.parse(req.body);
    const codeHash = hashActivationCode(input.code);
    const cleanEmail = input.email.toLowerCase().trim();

    const result = await withTransaction(async (conn) => {
      // Lock the code row to prevent race-condition double activation
      const [codeRows] = await conn.query<any[]>(
        `SELECT * FROM activation_codes WHERE code_hash = ? FOR UPDATE`,
        [codeHash]
      );

      if (codeRows.length === 0) {
        throw new AppError(404, 'Invalid activation code.');
      }

      const codeRow = codeRows[0];
      if (codeRow.status !== 'unused') {
        throw new AppError(
          409,
          codeRow.status === 'used'
            ? 'This activation code has already been activated.'
            : `Activation code is ${codeRow.status} and cannot be activated.`
        );
      }

      if (codeRow.expires_at && new Date(codeRow.expires_at) < new Date()) {
        throw new AppError(410, 'Activation code has expired.');
      }

      const [existingUsers] = await conn.query<any[]>(
        'SELECT id FROM users WHERE email = ?',
        [cleanEmail]
      );
      if (existingUsers.length > 0) {
        throw new AppError(
          409,
          'An account with this email already exists. Please sign in to the Student Portal.'
        );
      }

      const pwHash = await hashPassword(input.password);
      const [userRes] = await conn.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, 'student', 1)`,
        [input.name.trim(), cleanEmail, input.phone.trim(), pwHash]
      );
      const userId = userRes.insertId as number;

      // Generate deterministic unique participant ID
      const [maxRows] = await conn.query<any[]>('SELECT COALESCE(MAX(id), 0) AS max_id FROM students');
      const nextNum = Number(maxRows[0].max_id) + 1;
      const participantId = `FST27-${String(nextNum).padStart(4, '0')}`;

      const [studentRes] = await conn.query<any>(
        `INSERT INTO students
          (user_id, participant_id, roll_number, college_name, department, year_of_study, city, pass_tier, activation_status, food_token_balance, emergency_contact)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'activated', ?, ?)`,
        [
          userId,
          participantId,
          input.rollNumber.trim() || null,
          input.collegeName.trim(),
          input.department.trim(),
          input.yearOfStudy.trim(),
          input.city.trim() || null,
          codeRow.pass_tier,
          codeRow.entitlement_tokens,
          input.emergencyContact.trim() || null
        ]
      );
      const studentId = studentRes.insertId as number;

      // Mark activation code used + record code_activations
      await conn.query(
        `UPDATE activation_codes SET status = 'used' WHERE id = ?`,
        [codeRow.id]
      );
      await conn.query(
        `INSERT INTO code_activations (activation_code_id, student_id, user_id, activated_ip, user_agent)
         VALUES (?, ?, ?, ?, ?)`,
        [
          codeRow.id,
          studentId,
          userId,
          req.ip ?? null,
          (req.headers['user-agent'] || '').slice(0, 250)
        ]
      );

      // Generate signed QR Entry Pass
      const passCode = `PASS-${participantId}`;
      const signedPass = signQrPayload({
        type: 'ENTRY_PASS',
        passCode,
        participantId,
        studentId,
        passCategory: codeRow.pass_tier,
        day1: Boolean(codeRow.day1_access),
        day2: Boolean(codeRow.day2_access),
        starNight: Boolean(codeRow.star_night_access)
      });

      await conn.query(
        `INSERT INTO entry_passes
          (pass_code, student_id, qr_payload, qr_signature, day1_allowed, day2_allowed, star_night_allowed, pass_category, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          passCode,
          studentId,
          signedPass.payload,
          signedPass.signature,
          codeRow.day1_access,
          codeRow.day2_access,
          codeRow.star_night_access,
          codeRow.pass_tier
        ]
      );

      // Insert participant benefits
      let parsedBenefits: Array<{ code?: string; title?: string; qty?: number }> = [];
      try {
        parsedBenefits = JSON.parse(codeRow.benefits_json);
      } catch {
        parsedBenefits = [];
      }
      if (!Array.isArray(parsedBenefits) || parsedBenefits.length === 0) {
        parsedBenefits = [
          { code: 'ENTRY_PASS', title: 'FESTORA 2027 Campus Entry Pass', qty: 1 },
          { code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Court Tokens', qty: codeRow.entitlement_tokens }
        ];
      }

      for (const b of parsedBenefits) {
        await conn.query(
          `INSERT INTO participant_benefits (student_id, benefit_code, title, description, quantity_total, quantity_used, status)
           VALUES (?, ?, ?, ?, ?, 0, 'active')`,
          [
            studentId,
            b.code || 'BENEFIT',
            b.title || 'Fest Entitlement',
            'Assigned automatically via prepaid activation code',
            Number(b.qty ?? 1)
          ]
        );
      }

      // Issue digital prepaid food tokens
      const createdTokens: Array<{ tokenCode: string; qrPayload: string }> = [];
      for (let i = 1; i <= Number(codeRow.entitlement_tokens || 0); i++) {
        const tokenCode = `FTK-${participantId.replace('FST27-', '')}-${String(i).padStart(2, '0')}`;
        const signedToken = signQrPayload({
          type: 'FOOD_TOKEN',
          tokenCode,
          studentId,
          participantId,
          value: 1
        });
        await conn.query(
          `INSERT INTO food_tokens (token_code, token_hash, student_id, token_value, status, qr_payload)
           VALUES (?, ?, ?, 1, 'available', ?)`,
          [tokenCode, hashToken(tokenCode), studentId, signedToken.payload]
        );
        createdTokens.push({ tokenCode, qrPayload: signedToken.payload });
      }

      // Record offline prepaid transaction link (never fabricating online payment)
      const receiptRef =
        codeRow.payment_reference || `PREPAID-${participantId}-${codeRow.id}`;
      const [existingTx] = await conn.query<any[]>(
        'SELECT id FROM transactions WHERE receipt_reference = ?',
        [receiptRef]
      );
      if (existingTx.length === 0) {
        await conn.query(
          `INSERT INTO transactions
            (receipt_reference, student_id, activation_code_id, payer_name, payer_phone, amount_inr, payment_mode, verification_status, notes)
           VALUES (?, ?, ?, ?, ?, 0.00, 'college_counter', ?, ?)`,
          [
            receiptRef,
            studentId,
            codeRow.id,
            input.name.trim(),
            input.phone.trim(),
            codeRow.payment_verified ? 'verified' : 'pending',
            'Activated using college-issued prepaid unique code'
          ]
        );
      } else {
        await conn.query(
          `UPDATE transactions SET student_id = ?, activation_code_id = ? WHERE id = ?`,
          [studentId, codeRow.id, existingTx[0].id]
        );
      }

      await logAudit(
        {
          userId,
          actorRole: 'student',
          action: 'CODE_ACTIVATED',
          entityType: 'activation_code',
          entityId: codeRow.id,
          ipAddress: req.ip,
          metadata: { participantId, passTier: codeRow.pass_tier }
        },
        conn
      );

      const authUser = {
        userId,
        email: cleanEmail,
        name: input.name.trim(),
        role: 'student' as const,
        studentId,
        vendorId: null,
        stallId: null
      };

      const token = signAuthToken(authUser);

      return {
        token,
        user: { ...authUser, participantId },
        activation: {
          participantId,
          passCode,
          passTier: codeRow.pass_tier,
          qrPayload: signedPass.payload,
          day1Allowed: Boolean(codeRow.day1_access),
          day2Allowed: Boolean(codeRow.day2_access),
          starNightAllowed: Boolean(codeRow.star_night_access),
          foodTokenBalance: Number(codeRow.entitlement_tokens),
          benefits: parsedBenefits,
          receiptReference: receiptRef,
          tokensCount: createdTokens.length
        }
      };
    });

    emitEvent('stats:updated', { type: 'activation', participantId: result.activation.participantId });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// ================= ADMIN CODE MANAGEMENT =================
const adminRoles = ['super_admin', 'registration_manager'] as const;

router.get(
  '/admin/codes',
  requireAuth,
  requireRoles(...adminRoles, 'finance_manager'),
  async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
      const offset = (page - 1) * limit;

      const where: string[] = [];
      const params: unknown[] = [];

      if (status && ['unused', 'used', 'blocked', 'revoked'].includes(status)) {
        where.push('ac.status = ?');
        params.push(status);
      }
      if (search) {
        where.push(
          '(ac.code_mask LIKE ? OR ac.batch_label LIKE ? OR ac.assigned_name LIKE ? OR ac.payment_reference LIKE ?)'
        );
        const like = `%${search}%`;
        params.push(like, like, like, like);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const [countRows] = await pool.query<any[]>(
        `SELECT COUNT(*) AS total FROM activation_codes ac ${whereSql}`,
        params
      );

      const [rows] = await pool.query<any[]>(
        `SELECT ac.id, ac.code_mask, ac.batch_label, ac.pass_tier, ac.entitlement_tokens,
                ac.day1_access, ac.day2_access, ac.star_night_access, ac.status,
                ac.assigned_name, ac.assigned_phone, ac.assigned_email,
                ac.payment_reference, ac.payment_verified, ac.created_at,
                ca.activated_at, s.participant_id, u.name AS activated_by_name
         FROM activation_codes ac
         LEFT JOIN code_activations ca ON ca.activation_code_id = ac.id
         LEFT JOIN students s ON s.id = ca.student_id
         LEFT JOIN users u ON u.id = ca.user_id
         ${whereSql}
         ORDER BY ac.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );

      const [summaryRows] = await pool.query<any[]>(
        `SELECT
           COUNT(*) AS total_codes,
           SUM(CASE WHEN status = 'unused' THEN 1 ELSE 0 END) AS unused_codes,
           SUM(CASE WHEN status = 'used' THEN 1 ELSE 0 END) AS used_codes,
           SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) AS blocked_codes,
           SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked_codes
         FROM activation_codes`
      );

      res.json({
        codes: rows,
        summary: summaryRows[0],
        pagination: { page, limit, total: countRows[0].total }
      });
    } catch (err) {
      next(err);
    }
  }
);

const bulkGenerateSchema = z.object({
  count: z.number().int().min(1).max(1000),
  batchLabel: z.string().min(2).max(80),
  prefix: z.string().min(2).max(10).default('FST27'),
  passTier: z.enum(['standard', 'vip', 'all_access']).default('standard'),
  entitlementTokens: z.number().int().min(0).max(20).default(3),
  day1Access: z.boolean().default(true),
  day2Access: z.boolean().default(true),
  starNightAccess: z.boolean().default(true),
  paymentVerified: z.boolean().default(true)
});

router.post(
  '/admin/generate',
  requireAuth,
  requireRoles(...adminRoles),
  async (req, res, next) => {
    try {
      const cfg = bulkGenerateSchema.parse(req.body);
      const benefits = JSON.stringify([
        ...(cfg.day1Access || cfg.day2Access
          ? [{ code: 'ENTRY_DAYS', title: 'Campus Fest Entry Pass', qty: (cfg.day1Access ? 1 : 0) + (cfg.day2Access ? 1 : 0) }]
          : []),
        ...(cfg.starNightAccess
          ? [{ code: 'STAR_NIGHT_ACCESS', title: 'Star Night Access (14 Feb 2027)', qty: 1 }]
          : []),
        ...(cfg.entitlementTokens > 0
          ? [{ code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Court Tokens', qty: cfg.entitlementTokens }]
          : [])
      ]);

      const generatedPlainCodes: Array<{ code: string; mask: string; batch: string; passTier: string; tokens: number }> = [];

      await withTransaction(async (conn) => {
        const chunkSize = 200;
        const records: any[][] = [];

        for (let i = 0; i < cfg.count; i++) {
          const plain = generatePlainActivationCode(cfg.prefix.toUpperCase());
          const codeHash = hashActivationCode(plain);
          const codeMask = maskActivationCode(plain);
          generatedPlainCodes.push({
            code: plain,
            mask: codeMask,
            batch: cfg.batchLabel,
            passTier: cfg.passTier,
            tokens: cfg.entitlementTokens
          });
          records.push([
            codeHash,
            codeMask,
            cfg.batchLabel,
            cfg.passTier,
            cfg.entitlementTokens,
            benefits,
            cfg.day1Access ? 1 : 0,
            cfg.day2Access ? 1 : 0,
            cfg.starNightAccess ? 1 : 0,
            'unused',
            cfg.paymentVerified ? 1 : 0,
            req.user!.userId
          ]);
        }

        for (let i = 0; i < records.length; i += chunkSize) {
          const slice = records.slice(i, i + chunkSize);
          await conn.query(
            `INSERT INTO activation_codes
              (code_hash, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json, day1_access, day2_access, star_night_access, status, payment_verified, created_by)
             VALUES ?`,
            [slice]
          );
        }

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'BULK_CODES_GENERATED',
            entityType: 'activation_code',
            ipAddress: req.ip,
            metadata: { count: cfg.count, batchLabel: cfg.batchLabel, passTier: cfg.passTier }
          },
          conn
        );
      });

      res.status(201).json({
        message: `Generated ${cfg.count} unique activation codes. Download/save this list now — plaintext codes are hashed in the database.`,
        generatedCount: generatedPlainCodes.length,
        codes: generatedPlainCodes
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admin/import-csv',
  requireAuth,
  requireRoles(...adminRoles),
  upload.single('file'),
  async (req, res, next) => {
    try {
      let csvText = '';
      if (req.file) {
        csvText = req.file.buffer.toString('utf8');
      } else if (typeof req.body.csvText === 'string') {
        csvText = req.body.csvText;
      } else {
        throw new AppError(400, 'Provide a CSV file or csvText payload.');
      }

      const records = parse(csvText, {
        columns: true,
        skip_empty_lines: true,
        trim: true
      }) as Array<Record<string, string>>;

      if (records.length === 0 || records.length > 2000) {
        throw new AppError(400, 'CSV must contain between 1 and 2000 rows.');
      }

      let inserted = 0;
      let skipped = 0;

      await withTransaction(async (conn) => {
        for (const r of records) {
          const rawCode = r.code || r.activation_code || r.Code || '';
          if (!rawCode || normalizeCode(rawCode).length < 3) {
            skipped++;
            continue;
          }
          const codeHash = hashActivationCode(rawCode);
          const codeMask = maskActivationCode(rawCode);
          const passTier = ['standard', 'vip', 'all_access'].includes((r.pass_tier || '').toLowerCase())
            ? r.pass_tier.toLowerCase()
            : 'standard';
          const tokens = Math.max(0, Number(r.entitlement_tokens || r.tokens || 3) || 0);
          const benefits = JSON.stringify([
            { code: 'ENTRY_ALL_DAYS', title: 'Campus Entry Pass', qty: 2 },
            { code: 'STAR_NIGHT_ACCESS', title: 'Star Night Access', qty: 1 },
            { code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Tokens', qty: tokens }
          ]);

          try {
            await conn.query(
              `INSERT INTO activation_codes
                (code_hash, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json, day1_access, day2_access, star_night_access, status, assigned_name, assigned_phone, assigned_email, payment_reference, payment_verified, created_by)
               VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1, 'unused', ?, ?, ?, ?, 1, ?)`,
              [
                codeHash,
                codeMask,
                r.batch_label || 'CSV-IMPORT',
                passTier,
                tokens,
                benefits,
                r.assigned_name || r.name || null,
                r.assigned_phone || r.phone || null,
                r.assigned_email || r.email || null,
                r.payment_reference || r.receipt || null,
                req.user!.userId
              ]
            );
            inserted++;
          } catch {
            skipped++;
          }
        }

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'CODES_CSV_IMPORTED',
            entityType: 'activation_code',
            ipAddress: req.ip,
            metadata: { inserted, skipped }
          },
          conn
        );
      });

      res.json({ inserted, skipped });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/export-csv',
  requireAuth,
  requireRoles(...adminRoles, 'finance_manager'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>(
        `SELECT ac.id, ac.code_mask, ac.batch_label, ac.pass_tier, ac.entitlement_tokens,
                ac.status, ac.assigned_name, ac.assigned_phone, ac.assigned_email,
                ac.payment_reference, ac.payment_verified, s.participant_id, ca.activated_at
         FROM activation_codes ac
         LEFT JOIN code_activations ca ON ca.activation_code_id = ac.id
         LEFT JOIN students s ON s.id = ca.student_id
         ORDER BY ac.id DESC`
      );
      const csv = stringify(rows, { header: true });
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="festora-2027-activation-codes.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

const assignCodeSchema = z.object({
  assignedName: z.string().min(2).max(120),
  assignedPhone: z.string().max(24).optional().default(''),
  assignedEmail: z.string().email().optional().or(z.literal('')),
  paymentReference: z.string().max(80).optional().default(''),
  entitlementTokens: z.number().int().min(0).max(20).optional()
});

router.patch(
  '/admin/codes/:id/assign',
  requireAuth,
  requireRoles(...adminRoles),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const body = assignCodeSchema.parse(req.body);
      await pool.query(
        `UPDATE activation_codes
         SET assigned_name = ?, assigned_phone = ?, assigned_email = ?,
             payment_reference = COALESCE(NULLIF(?, ''), payment_reference),
             entitlement_tokens = COALESCE(?, entitlement_tokens)
         WHERE id = ? AND status = 'unused'`,
        [
          body.assignedName,
          body.assignedPhone || null,
          body.assignedEmail || null,
          body.paymentReference,
          body.entitlementTokens ?? null,
          id
        ]
      );
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'CODE_ASSIGNED',
        entityType: 'activation_code',
        entityId: id,
        ipAddress: req.ip,
        metadata: body
      });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/admin/codes/:id/status',
  requireAuth,
  requireRoles(...adminRoles),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { status } = z.object({ status: z.enum(['unused', 'blocked', 'revoked']) }).parse(req.body);
      const [rows] = await pool.query<any[]>('SELECT status FROM activation_codes WHERE id = ?', [id]);
      if (rows.length === 0) throw new AppError(404, 'Activation code not found.');
      if (rows[0].status === 'used') {
        throw new AppError(409, 'Cannot change status of an already activated code.');
      }

      await pool.query('UPDATE activation_codes SET status = ? WHERE id = ?', [status, id]);
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: `CODE_${status.toUpperCase()}`,
        entityType: 'activation_code',
        entityId: id,
        ipAddress: req.ip
      });
      res.json({ updated: true, status });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/history',
  requireAuth,
  requireRoles(...adminRoles, 'finance_manager'),
  async (_req, res, next) => {
    try {
      const [rows] = await pool.query<any[]>(
        `SELECT ca.id, ca.activated_at, ca.activated_ip,
                ac.code_mask, ac.batch_label, ac.pass_tier, ac.entitlement_tokens,
                s.participant_id, s.department, u.name AS student_name, u.email
         FROM code_activations ca
         JOIN activation_codes ac ON ac.id = ca.activation_code_id
         JOIN students s ON s.id = ca.student_id
         JOIN users u ON u.id = ca.user_id
         ORDER BY ca.activated_at DESC
         LIMIT 200`
      );
      res.json({ history: rows });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
