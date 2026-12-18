import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../config/db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { logAudit } from '../services/audit.js';
import { emitEvent } from '../services/socket.js';

const router = Router();

const eventStaffRoles = [
  'super_admin',
  'event_coordinator',
  'cultural_team',
  'technical_team'
] as const;

// Public list of published events
router.get('/', async (_req, res, next) => {
  try {
    const [events] = await pool.query<any[]>(
      `SELECT e.*,
              (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.registration_status != 'withdrawn') AS registered_count
       FROM events e
       ORDER BY e.category, e.event_day, e.start_time`
    );
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

const eventSchema = z.object({
  title: z.string().min(2).max(140),
  category: z.enum(['cultural', 'technical']),
  description: z.string().min(5),
  rules: z.string().min(3),
  venue: z.string().min(2).max(140),
  eventDay: z.enum(['day_1', 'day_2']),
  startTime: z.string().min(2).max(32),
  endTime: z.string().min(2).max(32),
  participationType: z.enum(['individual', 'team', 'both']),
  minTeamSize: z.number().int().min(1).max(20).default(1),
  maxTeamSize: z.number().int().min(1).max(20).default(1),
  maxParticipants: z.number().int().min(1).max(2000).default(100),
  coordinatorName: z.string().max(120).optional().default('Event Committee'),
  coordinatorPhone: z.string().max(24).optional().default(''),
  prizeSummary: z.string().max(200).optional().default('Trophy & Merit Certificates'),
  isPublished: z.boolean().default(true)
});

router.post(
  '/',
  requireAuth,
  requireRoles(...eventStaffRoles),
  async (req, res, next) => {
    try {
      const data = eventSchema.parse(req.body);
      const slugBase = data.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const slug = `${slugBase}-${crypto.randomBytes(2).toString('hex')}`;

      const [result] = await pool.query<any>(
        `INSERT INTO events
          (slug, title, category, description, rules, venue, event_day, start_time, end_time, participation_type, min_team_size, max_team_size, max_participants, coordinator_id, coordinator_name, coordinator_phone, prize_summary, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          slug,
          data.title,
          data.category,
          data.description,
          data.rules,
          data.venue,
          data.eventDay,
          data.startTime,
          data.endTime,
          data.participationType,
          data.minTeamSize,
          data.maxTeamSize,
          data.maxParticipants,
          req.user!.userId,
          data.coordinatorName,
          data.coordinatorPhone || null,
          data.prizeSummary,
          data.isPublished ? 1 : 0
        ]
      );

      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'EVENT_CREATED',
        entityType: 'event',
        entityId: result.insertId,
        ipAddress: req.ip
      });

      emitEvent('events:updated', { id: result.insertId });
      res.status(201).json({ id: result.insertId, slug });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  requireAuth,
  requireRoles(...eventStaffRoles),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const data = eventSchema.partial().parse(req.body);
      await pool.query(
        `UPDATE events
         SET title = COALESCE(?, title),
             category = COALESCE(?, category),
             description = COALESCE(?, description),
             rules = COALESCE(?, rules),
             venue = COALESCE(?, venue),
             event_day = COALESCE(?, event_day),
             start_time = COALESCE(?, start_time),
             end_time = COALESCE(?, end_time),
             participation_type = COALESCE(?, participation_type),
             min_team_size = COALESCE(?, min_team_size),
             max_team_size = COALESCE(?, max_team_size),
             max_participants = COALESCE(?, max_participants),
             coordinator_name = COALESCE(?, coordinator_name),
             coordinator_phone = COALESCE(?, coordinator_phone),
             prize_summary = COALESCE(?, prize_summary),
             is_published = COALESCE(?, is_published)
         WHERE id = ?`,
        [
          data.title ?? null,
          data.category ?? null,
          data.description ?? null,
          data.rules ?? null,
          data.venue ?? null,
          data.eventDay ?? null,
          data.startTime ?? null,
          data.endTime ?? null,
          data.participationType ?? null,
          data.minTeamSize ?? null,
          data.maxTeamSize ?? null,
          data.maxParticipants ?? null,
          data.coordinatorName ?? null,
          data.coordinatorPhone ?? null,
          data.prizeSummary ?? null,
          data.isPublished === undefined ? null : data.isPublished ? 1 : 0,
          id
        ]
      );

      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'EVENT_UPDATED',
        entityType: 'event',
        entityId: id,
        ipAddress: req.ip
      });
      emitEvent('events:updated', { id });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireRoles('super_admin', 'event_coordinator'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      await pool.query('DELETE FROM events WHERE id = ?', [id]);
      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'EVENT_DELETED',
        entityType: 'event',
        entityId: id,
        ipAddress: req.ip
      });
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

const registerSchema = z.object({
  mode: z.enum(['individual', 'create_team', 'join_team']).default('individual'),
  teamName: z.string().min(2).max(120).optional(),
  teamCode: z.string().min(3).max(32).optional()
});

// Student event registration (individual or team)
router.post(
  '/:id/register',
  requireAuth,
  requireRoles('student'),
  async (req, res, next) => {
    try {
      const eventId = Number(req.params.id);
      const studentId = req.user!.studentId;
      if (!studentId) throw new AppError(400, 'Student profile required.');

      const body = registerSchema.parse(req.body || {});

      const result = await withTransaction(async (conn) => {
        const [evRows] = await conn.query<any[]>(
          'SELECT * FROM events WHERE id = ? FOR UPDATE',
          [eventId]
        );
        if (evRows.length === 0) throw new AppError(404, 'Event not found.');
        const ev = evRows[0];

        const [existing] = await conn.query<any[]>(
          'SELECT id, registration_status FROM event_registrations WHERE event_id = ? AND student_id = ?',
          [eventId, studentId]
        );
        if (existing.length > 0 && existing[0].registration_status !== 'withdrawn') {
          throw new AppError(409, 'You are already registered for this event.');
        }

        const [countRows] = await conn.query<any[]>(
          `SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ? AND registration_status != 'withdrawn'`,
          [eventId]
        );
        if (countRows[0].cnt >= ev.max_participants) {
          throw new AppError(409, 'This event has reached its maximum participant limit.');
        }

        let teamId: number | null = null;
        let teamCode: string | null = null;

        if (body.mode === 'create_team') {
          if (ev.participation_type === 'individual') {
            throw new AppError(400, 'This event only allows individual registration.');
          }
          if (!body.teamName) throw new AppError(400, 'Team name is required.');
          teamCode = `TM-${eventId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const [tRes] = await conn.query<any>(
            `INSERT INTO teams (event_id, team_name, team_code, captain_student_id, status)
             VALUES (?, ?, ?, ?, 'confirmed')`,
            [eventId, body.teamName.trim(), teamCode, studentId]
          );
          teamId = tRes.insertId;
        } else if (body.mode === 'join_team') {
          if (!body.teamCode) throw new AppError(400, 'Team code is required.');
          const [teamRows] = await conn.query<any[]>(
            'SELECT * FROM teams WHERE event_id = ? AND team_code = ?',
            [eventId, body.teamCode.trim().toUpperCase()]
          );
          if (teamRows.length === 0) throw new AppError(404, 'Team code not found for this event.');
          const team = teamRows[0];
          const [memberCountRows] = await conn.query<any[]>(
            `SELECT COUNT(*) AS cnt FROM event_registrations WHERE team_id = ? AND registration_status != 'withdrawn'`,
            [team.id]
          );
          if (memberCountRows[0].cnt >= ev.max_team_size) {
            throw new AppError(409, `Team is already full (max ${ev.max_team_size} members).`);
          }
          teamId = team.id;
          teamCode = team.team_code;
        } else if (ev.participation_type === 'team') {
          throw new AppError(400, 'This is a team event. Create or join a team.');
        }

        if (existing.length > 0) {
          await conn.query(
            `UPDATE event_registrations SET team_id = ?, registration_status = 'registered' WHERE id = ?`,
            [teamId, existing[0].id]
          );
        } else {
          await conn.query(
            `INSERT INTO event_registrations (event_id, student_id, team_id, registration_status)
             VALUES (?, ?, ?, 'registered')`,
            [eventId, studentId, teamId]
          );
        }

        await logAudit(
          {
            userId: req.user!.userId,
            actorRole: 'student',
            action: 'EVENT_REGISTERED',
            entityType: 'event',
            entityId: eventId,
            ipAddress: req.ip,
            metadata: { mode: body.mode, teamId }
          },
          conn
        );

        return { registered: true, eventId, teamId, teamCode };
      });

      emitEvent('events:updated', { id: eventId });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Staff: View event participants & scores
router.get(
  '/:id/participants',
  requireAuth,
  requireRoles(...eventStaffRoles, 'registration_manager'),
  async (req, res, next) => {
    try {
      const eventId = Number(req.params.id);
      const [rows] = await pool.query<any[]>(
        `SELECT er.*, s.participant_id, s.department, s.year_of_study,
                u.name AS student_name, u.email, u.phone,
                t.team_name, t.team_code
         FROM event_registrations er
         JOIN students s ON s.id = er.student_id
         JOIN users u ON u.id = s.user_id
         LEFT JOIN teams t ON t.id = er.team_id
         WHERE er.event_id = ?
         ORDER BY COALESCE(er.rank_position, 999) ASC, er.score DESC, er.created_at ASC`,
        [eventId]
      );
      res.json({ participants: rows });
    } catch (err) {
      next(err);
    }
  }
);

// Staff: Mark event attendance & judge score/winner
router.patch(
  '/registrations/:regId/evaluate',
  requireAuth,
  requireRoles(...eventStaffRoles),
  async (req, res, next) => {
    try {
      const regId = Number(req.params.regId);
      const data = z
        .object({
          attendanceMarked: z.boolean().optional(),
          score: z.number().min(0).max(1000).nullable().optional(),
          rankPosition: z.number().int().min(1).max(100).nullable().optional(),
          remarks: z.string().max(255).nullable().optional()
        })
        .parse(req.body);

      await pool.query(
        `UPDATE event_registrations
         SET attendance_marked = COALESCE(?, attendance_marked),
             attendance_at = CASE WHEN ? = 1 THEN COALESCE(attendance_at, NOW()) ELSE attendance_at END,
             registration_status = CASE WHEN ? = 1 THEN 'checked_in' ELSE registration_status END,
             score = ?,
             rank_position = ?,
             remarks = COALESCE(?, remarks)
         WHERE id = ?`,
        [
          data.attendanceMarked === undefined ? null : data.attendanceMarked ? 1 : 0,
          data.attendanceMarked ? 1 : 0,
          data.attendanceMarked ? 1 : 0,
          data.score ?? null,
          data.rankPosition ?? null,
          data.remarks ?? null,
          regId
        ]
      );

      await logAudit({
        userId: req.user!.userId,
        actorRole: req.user!.role,
        action: 'EVENT_SCORE_UPDATED',
        entityType: 'event_registration',
        entityId: regId,
        ipAddress: req.ip,
        metadata: data
      });

      emitEvent('leaderboards:updated', { regId });
      res.json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
