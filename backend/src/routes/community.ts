import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { pool } from '../config/db.js';
import { optionalAuth, requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

// Lost & Found
router.get('/lost-found', async (_req, res, next) => {
  try {
    const [items] = await pool.query<any[]>(
      'SELECT * FROM lost_and_found ORDER BY created_at DESC LIMIT 100'
    );
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post('/lost-found', optionalAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        itemType: z.enum(['lost', 'found']),
        title: z.string().min(2).max(140),
        description: z.string().min(4),
        location: z.string().min(2).max(140),
        contactName: z.string().min(2).max(120),
        contactPhone: z.string().min(8).max(24)
      })
      .parse(req.body);
    const [r] = await pool.query<any>(
      `INSERT INTO lost_and_found (item_type, title, description, location, contact_name, contact_phone, status, reported_by)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
      [
        data.itemType,
        data.title,
        data.description,
        data.location,
        data.contactName,
        data.contactPhone,
        req.user?.userId ?? null
      ]
    );
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/lost-found/:id',
  requireAuth,
  requireRoles('super_admin', 'registration_manager', 'event_coordinator', 'gate_volunteer'),
  async (req, res, next) => {
    try {
      const { status } = z.object({ status: z.enum(['open', 'claimed', 'resolved']) }).parse(req.body);
      await pool.query('UPDATE lost_and_found SET status = ? WHERE id = ?', [
        status,
        Number(req.params.id)
      ]);
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// Help Desk Tickets
router.get(
  '/help-desk',
  requireAuth,
  requireRoles('super_admin', 'registration_manager', 'event_coordinator'),
  async (_req, res, next) => {
    try {
      const [tickets] = await pool.query<any[]>(
        'SELECT * FROM help_desk_tickets ORDER BY created_at DESC LIMIT 150'
      );
      res.json({ tickets });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/help-desk', optionalAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        requesterName: z.string().min(2).max(120),
        requesterContact: z.string().min(5).max(120),
        category: z.string().min(2).max(60),
        subject: z.string().min(3).max(180),
        message: z.string().min(5)
      })
      .parse(req.body);
    const ticketCode = `HLP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [r] = await pool.query<any>(
      `INSERT INTO help_desk_tickets (ticket_code, requester_name, requester_contact, category, subject, message, status, user_id)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
      [
        ticketCode,
        data.requesterName,
        data.requesterContact,
        data.category,
        data.subject,
        data.message,
        req.user?.userId ?? null
      ]
    );
    res.status(201).json({ id: r.insertId, ticketCode });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/help-desk/:id',
  requireAuth,
  requireRoles('super_admin', 'registration_manager', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          status: z.enum(['open', 'in_progress', 'resolved']),
          adminReply: z.string().optional()
        })
        .parse(req.body);
      await pool.query(
        'UPDATE help_desk_tickets SET status = ?, admin_reply = COALESCE(?, admin_reply) WHERE id = ?',
        [data.status, data.adminReply ?? null, Number(req.params.id)]
      );
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

// Feedback
router.get('/feedback', async (_req, res, next) => {
  try {
    const [items] = await pool.query<any[]>(
      'SELECT id, name, rating, category, comment, created_at FROM feedback ORDER BY created_at DESC LIMIT 50'
    );
    res.json({ feedback: items });
  } catch (err) {
    next(err);
  }
});

router.post('/feedback', optionalAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).max(120),
        rating: z.number().int().min(1).max(5),
        category: z.string().min(2).max(60),
        comment: z.string().min(4)
      })
      .parse(req.body);
    const [r] = await pool.query<any>(
      `INSERT INTO feedback (user_id, name, rating, category, comment) VALUES (?, ?, ?, ?, ?)`,
      [req.user?.userId ?? null, data.name, data.rating, data.category, data.comment]
    );
    res.status(201).json({ id: r.insertId });
  } catch (err) {
    next(err);
  }
});

export default router;
