import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { requireAuth, signAuthToken, UserRole } from '../middleware/auth.js';
import { verifyPassword } from '../services/crypto.js';
import { logAudit } from '../services/audit.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4)
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const [rows] = await pool.query<any[]>(
      `SELECT u.id, u.name, u.email, u.phone, u.password_hash, u.role, u.is_active,
              s.id AS student_id, s.participant_id,
              v.id AS vendor_id, v.stall_id
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN vendors v ON v.user_id = u.id
       WHERE u.email = ?`,
      [email.toLowerCase().trim()]
    );

    if (rows.length === 0) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const user = rows[0];
    if (!user.is_active) {
      throw new AppError(403, 'Account is deactivated. Contact Fest Administration.');
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      await logAudit({
        userId: user.id,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip
      });
      throw new AppError(401, 'Invalid email or password.');
    }

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const authUser = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      studentId: user.student_id ?? null,
      vendorId: user.vendor_id ?? null,
      stallId: user.stall_id ?? null
    };

    const token = signAuthToken(authUser);

    await logAudit({
      userId: user.id,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      ipAddress: req.ip
    });

    res.json({
      token,
      user: {
        ...authUser,
        phone: user.phone,
        participantId: user.participant_id ?? null
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query<any[]>(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.last_login_at,
              s.id AS student_id, s.participant_id, s.pass_tier, s.activation_status, s.food_token_balance,
              v.id AS vendor_id, v.stall_id, fs.name AS stall_name
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN vendors v ON v.user_id = u.id
       LEFT JOIN food_stalls fs ON fs.id = v.stall_id
       WHERE u.id = ?`,
      [req.user!.userId]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'User not found.');
    }
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
