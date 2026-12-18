import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, hashToken, signQrPayload, verifyQrPayload } from '../services/crypto.js';
import { logAudit } from '../services/audit.js';
import { emitEvent } from '../services/socket.js';

const router = Router();

// Public: Browse stalls and menus
router.get('/stalls', async (_req, res, next) => {
  try {
    const [stalls] = await pool.query<any[]>(
      'SELECT * FROM food_stalls ORDER BY id ASC'
    );
    const [items] = await pool.query<any[]>(
      'SELECT * FROM food_items ORDER BY stall_id ASC, id ASC'
    );
    res.json({ stalls, items });
  } catch (err) {
    next(err);
  }
});

// Student: Reserve prepaid food tokens for an order at a stall
const reserveOrderSchema = z.object({
  stallId: z.number().int().positive(),
  items: z
    .array(
      z.object({
        foodItemId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(10)
      })
    )
    .min(1)
});

router.post(
  '/orders/reserve',
  requireAuth,
  requireRoles('student'),
  async (req, res, next) => {
    try {
      const studentId = req.user!.studentId;
      if (!studentId) throw new AppError(400, 'Student profile required.');
      const input = reserveOrderSchema.parse(req.body);

      const result = await withTransaction(async (conn) => {
        const [studentRows] = await conn.query<any[]>(
          'SELECT id, participant_id, food_token_balance FROM students WHERE id = ? FOR UPDATE',
          [studentId]
        );
        if (studentRows.length === 0) throw new AppError(404, 'Student not found.');
        const student = studentRows[0];

        const [stallRows] = await conn.query<any[]>(
          'SELECT id, name, is_active FROM food_stalls WHERE id = ?',
          [input.stallId]
        );
        if (stallRows.length === 0 || !stallRows[0].is_active) {
          throw new AppError(404, 'Selected food stall is unavailable.');
        }

        let totalTokens = 0;
        let totalInr = 0;
        const resolvedItems: Array<{
          foodItemId: number;
          name: string;
          quantity: number;
          tokenCost: number;
          subtotalTokens: number;
        }> = [];

        for (const reqItem of input.items) {
          const [itemRows] = await conn.query<any[]>(
            'SELECT * FROM food_items WHERE id = ? AND stall_id = ? FOR UPDATE',
            [reqItem.foodItemId, input.stallId]
          );
          if (itemRows.length === 0) {
            throw new AppError(404, 'Food item not found at this stall.');
          }
          const item = itemRows[0];
          if (!item.is_available || item.stock_qty < reqItem.quantity) {
            throw new AppError(409, `Insufficient stock for ${item.name}.`);
          }
          const subTokens = item.token_cost * reqItem.quantity;
          totalTokens += subTokens;
          totalInr += Number(item.price_inr) * reqItem.quantity;
          resolvedItems.push({
            foodItemId: item.id,
            name: item.name,
            quantity: reqItem.quantity,
            tokenCost: item.token_cost,
            subtotalTokens: subTokens
          });

          await conn.query(
            'UPDATE food_items SET stock_qty = stock_qty - ? WHERE id = ?',
            [reqItem.quantity, item.id]
          );
        }

        // Check available prepaid tokens owned by student
        const [availTokens] = await conn.query<any[]>(
          `SELECT id, token_code FROM food_tokens
           WHERE student_id = ? AND status = 'available'
           ORDER BY id ASC
           LIMIT ? FOR UPDATE`,
          [studentId, totalTokens]
        );

        if (availTokens.length < totalTokens || student.food_token_balance < totalTokens) {
          throw new AppError(
            409,
            `Insufficient prepaid food tokens. Required: ${totalTokens}, Available: ${availTokens.length}.`
          );
        }

        const orderNumber = `ORD-${student.participant_id.replace('FST27-', '')}-${crypto
          .randomBytes(3)
          .toString('hex')
          .toUpperCase()}`;

        const [orderRes] = await conn.query<any>(
          `INSERT INTO food_orders
            (order_number, student_id, stall_id, total_tokens, total_inr, payment_source, status)
           VALUES (?, ?, ?, ?, ?, 'prepaid_entitlement', 'reserved')`,
          [orderNumber, studentId, input.stallId, totalTokens, totalInr]
        );
        const orderId = orderRes.insertId as number;

        for (const ri of resolvedItems) {
          await conn.query(
            `INSERT INTO food_order_items
              (order_id, food_item_id, item_name, quantity, token_cost_each, subtotal_tokens)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [orderId, ri.foodItemId, ri.name, ri.quantity, ri.tokenCost, ri.subtotalTokens]
          );
        }

        const tokenIds = availTokens.map((t) => t.id);
        await conn.query(
          `UPDATE food_tokens
           SET status = 'reserved', stall_id = ?, order_id = ?, reserved_at = NOW()
           WHERE id IN (?)`,
          [input.stallId, orderId, tokenIds]
        );

        await conn.query(
          'UPDATE students SET food_token_balance = food_token_balance - ? WHERE id = ?',
          [totalTokens, studentId]
        );

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: 'student',
            action: 'FOOD_ORDER_RESERVED',
            entityType: 'food_order',
            entityId: orderId,
            ipAddress: req.ip,
            metadata: { orderNumber, totalTokens, stallId: input.stallId }
          },
          conn
        );

        return {
          orderId,
          orderNumber,
          totalTokens,
          reservedTokens: availTokens.map((t) => t.token_code),
          stallName: stallRows[0].name
        };
      });

      emitEvent('food:updated', { stallId: input.stallId, type: 'order_reserved' });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// ================= VENDOR PORTAL =================
router.get(
  '/vendor/dashboard',
  requireAuth,
  requireRoles('food_vendor', 'super_admin'),
  async (req, res, next) => {
    try {
      const requestedStallId = req.query.stallId ? Number(req.query.stallId) : null;
      const stallId =
        req.user!.role === 'super_admin' && requestedStallId
          ? requestedStallId
          : req.user!.stallId;

      if (!stallId) throw new AppError(400, 'No food stall linked to this vendor account.');

      const [[stallRows], [menuItems], [orders], [redemptions]] = await Promise.all([
        pool.query<any[]>('SELECT * FROM food_stalls WHERE id = ?', [stallId]),
        pool.query<any[]>('SELECT * FROM food_items WHERE stall_id = ? ORDER BY id ASC', [stallId]),
        pool.query<any[]>(
          `SELECT fo.*, s.participant_id, u.name AS student_name
           FROM food_orders fo
           JOIN students s ON s.id = fo.student_id
           JOIN users u ON u.id = s.user_id
           WHERE fo.stall_id = ?
           ORDER BY fo.created_at DESC
           LIMIT 100`,
          [stallId]
        ),
        pool.query<any[]>(
          `SELECT tr.*, ft.token_code, s.participant_id, u.name AS student_name
           FROM token_redemptions tr
           JOIN food_tokens ft ON ft.id = tr.food_token_id
           JOIN students s ON s.id = tr.student_id
           JOIN users u ON u.id = s.user_id
           WHERE tr.stall_id = ?
           ORDER BY tr.redeemed_at DESC
           LIMIT 100`,
          [stallId]
        )
      ]);

      const orderIds = orders.map((o) => o.id);
      let itemsByOrder: Record<number, any[]> = {};
      if (orderIds.length > 0) {
        const [oItems] = await pool.query<any[]>(
          'SELECT * FROM food_order_items WHERE order_id IN (?)',
          [orderIds]
        );
        for (const it of oItems) {
          itemsByOrder[it.order_id] = itemsByOrder[it.order_id] || [];
          itemsByOrder[it.order_id].push(it);
        }
      }

      res.json({
        stall: stallRows[0] || null,
        menuItems,
        orders: orders.map((o) => ({ ...o, items: itemsByOrder[o.id] || [] })),
        redemptions
      });
    } catch (err) {
      next(err);
    }
  }
);

// Vendor: Scan Participant QR, Order Number, or Token QR/Code to verify & redeem
const redeemSchema = z.object({
  qrOrCode: z.string().min(3),
  tokenCount: z.number().int().min(1).max(10).default(1),
  orderNumber: z.string().optional()
});

router.post(
  '/vendor/redeem',
  requireAuth,
  requireRoles('food_vendor', 'super_admin'),
  async (req, res, next) => {
    try {
      const input = redeemSchema.parse(req.body);
      const stallId = req.user!.stallId || Number(req.body.stallId || 0);
      if (!stallId) throw new AppError(400, 'Vendor stall ID is required.');

      const result = await withTransaction(async (conn) => {
        const [vendorRows] = await conn.query<any[]>(
          'SELECT id FROM vendors WHERE stall_id = ? LIMIT 1',
          [stallId]
        );
        const vendorId = req.user!.vendorId || vendorRows[0]?.id;
        if (!vendorId) throw new AppError(400, 'No approved vendor record for this stall.');

        const raw = input.qrOrCode.trim();
        const verifiedQr = verifyQrPayload<{
          type: string;
          tokenCode?: string;
          participantId?: string;
          studentId?: number;
        }>(raw);

        let tokensToRedeem: any[] = [];
        let targetOrderId: number | null = null;
        let studentId: number | null = null;

        if (verifiedQr.valid && verifiedQr.data?.type === 'FOOD_TOKEN' && verifiedQr.data.tokenCode) {
          const [tRows] = await conn.query<any[]>(
            'SELECT * FROM food_tokens WHERE token_code = ? FOR UPDATE',
            [verifiedQr.data.tokenCode]
          );
          if (tRows.length === 0) throw new AppError(404, 'Food token not found.');
          tokensToRedeem = tRows;
        } else if (raw.toUpperCase().startsWith('FTK-')) {
          const [tRows] = await conn.query<any[]>(
            'SELECT * FROM food_tokens WHERE token_code = ? FOR UPDATE',
            [raw.toUpperCase()]
          );
          if (tRows.length === 0) throw new AppError(404, 'Food token code not found.');
          tokensToRedeem = tRows;
        } else if (raw.toUpperCase().startsWith('ORD-')) {
          const [oRows] = await conn.query<any[]>(
            'SELECT * FROM food_orders WHERE order_number = ? FOR UPDATE',
            [raw.toUpperCase()]
          );
          if (oRows.length === 0) throw new AppError(404, 'Order number not found.');
          const order = oRows[0];
          if (order.stall_id !== stallId) {
            throw new AppError(403, 'This order belongs to a different food stall.');
          }
          if (order.status === 'collected') {
            throw new AppError(409, 'Order has already been redeemed and collected.');
          }
          targetOrderId = order.id;
          studentId = order.student_id;
          const [tRows] = await conn.query<any[]>(
            `SELECT * FROM food_tokens WHERE order_id = ? AND status = 'reserved' FOR UPDATE`,
            [order.id]
          );
          if (tRows.length === 0) {
            throw new AppError(409, 'No unredeemed tokens remain on this order.');
          }
          tokensToRedeem = tRows;
        } else {
          // Participant QR or Participant ID (FST27-XXXX)
          let pid = raw.toUpperCase();
          if (verifiedQr.valid && verifiedQr.data?.participantId) {
            pid = verifiedQr.data.participantId;
          }
          const [sRows] = await conn.query<any[]>(
            'SELECT id, participant_id FROM students WHERE participant_id = ?',
            [pid]
          );
          if (sRows.length === 0) {
            throw new AppError(404, 'Unrecognized QR code, Participant ID, Order, or Token code.');
          }
          studentId = sRows[0].id;

          // First check if student has reserved tokens at THIS stall, else take available tokens
          const [reservedHere] = await conn.query<any[]>(
            `SELECT * FROM food_tokens
             WHERE student_id = ? AND stall_id = ? AND status = 'reserved'
             ORDER BY id ASC
             LIMIT ? FOR UPDATE`,
            [studentId, stallId, input.tokenCount]
          );

          if (reservedHere.length > 0) {
            tokensToRedeem = reservedHere;
            targetOrderId = reservedHere[0].order_id;
          } else {
            const [avail] = await conn.query<any[]>(
              `SELECT * FROM food_tokens
               WHERE student_id = ? AND status = 'available'
               ORDER BY id ASC
               LIMIT ? FOR UPDATE`,
              [studentId, input.tokenCount]
            );
            if (avail.length < input.tokenCount) {
              throw new AppError(
                409,
                `Participant only has ${avail.length} available token(s). Needed ${input.tokenCount}.`
              );
            }
            tokensToRedeem = avail;
          }
        }

        // Duplicate redemption protection!
        for (const tok of tokensToRedeem) {
          if (tok.status === 'redeemed') {
            throw new AppError(
              409,
              `Token ${tok.token_code} was already redeemed. Duplicate redemption prevented.`
            );
          }
          if (tok.status === 'expired' || tok.status === 'revoked') {
            throw new AppError(403, `Token ${tok.token_code} is ${tok.status}.`);
          }
          if (tok.status === 'reserved' && tok.stall_id && tok.stall_id !== stallId) {
            throw new AppError(
              403,
              `Token ${tok.token_code} is reserved for another stall.`
            );
          }
        }

        let deductedFromBalance = 0;
        for (const tok of tokensToRedeem) {
          if (tok.status === 'available') {
            deductedFromBalance += Number(tok.token_value || 1);
          }
          await conn.query(
            `UPDATE food_tokens
             SET status = 'redeemed', stall_id = ?, redeemed_at = NOW()
             WHERE id = ? AND status IN ('available', 'reserved')`,
            [stallId, tok.id]
          );
          await conn.query(
            `INSERT INTO token_redemptions
              (food_token_id, order_id, vendor_id, stall_id, student_id, redeemed_by_user_id, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              tok.id,
              tok.order_id || targetOrderId,
              vendorId,
              stallId,
              tok.student_id,
              req.user!.userId,
              `Redeemed via ${raw.slice(0, 24)}`
            ]
          );
        }

        const resolvedStudentId = studentId || tokensToRedeem[0].student_id;
        if (deductedFromBalance > 0) {
          await conn.query(
            'UPDATE students SET food_token_balance = GREATEST(0, food_token_balance - ?) WHERE id = ?',
            [deductedFromBalance, resolvedStudentId]
          );
        }

        if (targetOrderId) {
          const [remRows] = await conn.query<any[]>(
            `SELECT COUNT(*) AS rem FROM food_tokens WHERE order_id = ? AND status = 'reserved'`,
            [targetOrderId]
          );
          if (remRows[0].rem === 0) {
            await conn.query(
              `UPDATE food_orders SET status = 'collected', collected_at = NOW() WHERE id = ?`,
              [targetOrderId]
            );
          } else {
            await conn.query(
              `UPDATE food_orders SET status = 'partially_redeemed' WHERE id = ?`,
              [targetOrderId]
            );
          }
        }

        const [stInfo] = await conn.query<any[]>(
          `SELECT s.participant_id, u.name FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
          [resolvedStudentId]
        );

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'FOOD_TOKENS_REDEEMED',
            entityType: 'food_token',
            entityId: tokensToRedeem.map((t) => t.token_code).join(','),
            ipAddress: req.ip,
            metadata: { stallId, count: tokensToRedeem.length }
          },
          conn
        );

        return {
          redeemedCount: tokensToRedeem.length,
          tokenCodes: tokensToRedeem.map((t) => t.token_code),
          participantId: stInfo[0]?.participant_id,
          studentName: stInfo[0]?.name,
          orderId: targetOrderId
        };
      });

      emitEvent('food:updated', { stallId, type: 'token_redeemed' });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/vendor/orders/:orderId/collect',
  requireAuth,
  requireRoles('food_vendor', 'super_admin'),
  async (req, res, next) => {
    try {
      const orderId = Number(req.params.orderId);
      const stallId = req.user!.stallId;
      await withTransaction(async (conn) => {
        const [rows] = await conn.query<any[]>(
          'SELECT * FROM food_orders WHERE id = ? FOR UPDATE',
          [orderId]
        );
        if (rows.length === 0) throw new AppError(404, 'Order not found.');
        const order = rows[0];
        if (req.user!.role !== 'super_admin' && order.stall_id !== stallId) {
          throw new AppError(403, 'Access denied for this stall order.');
        }
        const [rem] = await conn.query<any[]>(
          `SELECT COUNT(*) AS cnt FROM food_tokens WHERE order_id = ? AND status != 'redeemed'`,
          [orderId]
        );
        if (rem[0].cnt > 0) {
          throw new AppError(400, 'Redeem the order tokens first before marking collected.');
        }
        await conn.query(
          `UPDATE food_orders SET status = 'collected', collected_at = COALESCE(collected_at, NOW()) WHERE id = ?`,
          [orderId]
        );
      });
      res.json({ collected: true });
    } catch (err) {
      next(err);
    }
  }
);

// Admin Food Court Management (stalls, vendors, menu items, assign tokens, reports)
router.post(
  '/admin/stalls',
  requireAuth,
  requireRoles('super_admin'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(120),
          code: z.string().min(2).max(32),
          cuisineType: z.string().min(2).max(80),
          locationZone: z.string().min(2).max(100),
          description: z.string().max(255).optional().default('')
        })
        .parse(req.body);

      const [resDb] = await pool.query<any>(
        `INSERT INTO food_stalls (name, code, cuisine_type, location_zone, description, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [data.name, data.code.toUpperCase(), data.cuisineType, data.locationZone, data.description]
      );
      res.status(201).json({ id: resDb.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admin/vendors',
  requireAuth,
  requireRoles('super_admin'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          name: z.string().min(2).max(120),
          email: z.string().email(),
          phone: z.string().min(8).max(24),
          password: z.string().min(6),
          stallId: z.number().int().positive(),
          businessName: z.string().min(2).max(140)
        })
        .parse(req.body);

      const vendorId = await withTransaction(async (conn) => {
        const pwHash = await hashPassword(data.password);
        const [uRes] = await conn.query<any>(
          `INSERT INTO users (name, email, phone, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, 'food_vendor', 1)`,
          [data.name, data.email.toLowerCase(), data.phone, pwHash]
        );
        const [vRes] = await conn.query<any>(
          `INSERT INTO vendors (user_id, stall_id, business_name, contact_phone, is_approved)
           VALUES (?, ?, ?, ?, 1)`,
          [uRes.insertId, data.stallId, data.businessName, data.phone]
        );
        return vRes.insertId;
      });
      res.status(201).json({ id: vendorId });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admin/items',
  requireAuth,
  requireRoles('super_admin', 'food_vendor'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          stallId: z.number().int().positive().optional(),
          name: z.string().min(2).max(120),
          category: z.string().min(2).max(60),
          priceInr: z.number().min(0),
          tokenCost: z.number().int().min(1).max(20),
          stockQty: z.number().int().min(0),
          isVeg: z.boolean().default(true)
        })
        .parse(req.body);

      const stallId = req.user!.role === 'food_vendor' ? req.user!.stallId : data.stallId;
      if (!stallId) throw new AppError(400, 'stallId required.');

      const [r] = await pool.query<any>(
        `INSERT INTO food_items (stall_id, name, category, price_inr, token_cost, stock_qty, is_veg, is_available)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [stallId, data.name, data.category, data.priceInr, data.tokenCost, data.stockQty, data.isVeg ? 1 : 0]
      );
      res.status(201).json({ id: r.insertId });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/admin/items/:id',
  requireAuth,
  requireRoles('super_admin', 'food_vendor'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = z
        .object({
          priceInr: z.number().min(0).optional(),
          tokenCost: z.number().int().min(1).max(20).optional(),
          stockQty: z.number().int().min(0).optional(),
          isAvailable: z.boolean().optional()
        })
        .parse(req.body);

      await pool.query(
        `UPDATE food_items
         SET price_inr = COALESCE(?, price_inr),
             token_cost = COALESCE(?, token_cost),
             stock_qty = COALESCE(?, stock_qty),
             is_available = COALESCE(?, is_available)
         WHERE id = ?`,
        [
          data.priceInr ?? null,
          data.tokenCost ?? null,
          data.stockQty ?? null,
          data.isAvailable === undefined ? null : data.isAvailable ? 1 : 0,
          id
        ]
      );
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: Assign additional prepaid food tokens to a student
router.post(
  '/admin/assign-tokens',
  requireAuth,
  requireRoles('super_admin', 'registration_manager'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          studentId: z.number().int().positive(),
          quantity: z.number().int().min(1).max(20)
        })
        .parse(req.body);

      await withTransaction(async (conn) => {
        const [sRows] = await conn.query<any[]>(
          'SELECT id, participant_id FROM students WHERE id = ? FOR UPDATE',
          [data.studentId]
        );
        if (sRows.length === 0) throw new AppError(404, 'Student not found.');
        const participantId = sRows[0].participant_id;

        for (let i = 0; i < data.quantity; i++) {
          const tokenCode = `FTK-${participantId.replace('FST27-', '')}-${crypto
            .randomBytes(2)
            .toString('hex')
            .toUpperCase()}`;
          const signed = signQrPayload({
            type: 'FOOD_TOKEN',
            tokenCode,
            studentId: data.studentId,
            participantId,
            value: 1
          });
          await conn.query(
            `INSERT INTO food_tokens (token_code, token_hash, student_id, token_value, status, qr_payload)
             VALUES (?, ?, ?, 1, 'available', ?)`,
            [tokenCode, hashToken(tokenCode), data.studentId, signed.payload]
          );
        }

        await conn.query(
          'UPDATE students SET food_token_balance = food_token_balance + ? WHERE id = ?',
          [data.quantity, data.studentId]
        );

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: req.user!.role,
            action: 'FOOD_TOKENS_GRANTED',
            entityType: 'student',
            entityId: data.studentId,
            ipAddress: req.ip,
            metadata: { quantity: data.quantity }
          },
          conn
        );
      });

      res.status(201).json({ assigned: data.quantity });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/reports',
  requireAuth,
  requireRoles('super_admin', 'finance_manager'),
  async (_req, res, next) => {
    try {
      const [stallReports] = await pool.query<any[]>(
        `SELECT fs.id, fs.name, fs.code, fs.location_zone,
                COUNT(DISTINCT fo.id) AS total_orders,
                COUNT(DISTINCT tr.id) AS redeemed_tokens,
                COALESCE(SUM(fo.total_inr), 0) AS total_value_inr
         FROM food_stalls fs
         LEFT JOIN food_orders fo ON fo.stall_id = fs.id
         LEFT JOIN token_redemptions tr ON tr.stall_id = fs.id
         GROUP BY fs.id
         ORDER BY redeemed_tokens DESC`
      );
      const [vendors] = await pool.query<any[]>(
        `SELECT v.*, u.name, u.email, fs.name AS stall_name
         FROM vendors v
         JOIN users u ON u.id = v.user_id
         JOIN food_stalls fs ON fs.id = v.stall_id`
      );
      res.json({ stallReports, vendors });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
