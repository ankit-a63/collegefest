import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// Official college & event metadata verified against https://gpballia.com/
const OFFICIAL_COLLEGE_INFO = {
  festName: 'FESTORA 2027',
  eventType: 'Cultural Fest cum Technical Fest 2027',
  tagline: 'Two Days. One Campus. Countless Memories.',
  dates: ['13 February 2027', '14 February 2027'],
  starNightDate: '14 February 2027',
  countdownTargetIso: '2027-02-13T09:00:00+05:30',
  college: {
    officialName: 'Government Polytechnic Bansdeeh, Ballia',
    portalTitle: 'Government Polytechnic Banshdeeh, Ballia',
    affiliation: 'Approved by AICTE, New Delhi & Affiliated to BTEUP (Board of Technical Education, Uttar Pradesh)',
    model: 'Operated under Public-Private Partnership (PPP) by Prerna Group',
    address: 'Husainabad, Banshdeeh, Ballia, Uttar Pradesh – 277219, India',
    website: 'https://gpballia.com/',
    principal: 'Mr. Abhishek Anand (Principal & Assistant Professor, Mechanical Engineering)',
    emails: ['admissions@gpballia.com', 'principal@gpballia.com'],
    phone: '+91-967135-6324',
    branches: [
      'Diploma in Mechanical Engineering',
      'Diploma in Computer Science & Engineering',
      'Diploma in Electronics & Communication Engineering',
      'Diploma in Fashion Design & Garment Technology',
      'Post Graduate Diploma in Sales & Marketing (PGDSM)'
    ],
    vision:
      'To be a leading technical institution, recognized for producing skilled professionals who drive technological and societal advancements, while continuously evolving to maintain educational excellence and fostering regional and national development.',
    mission:
      'To deliver high-quality technical education and skill development, empowering students to excel through innovation, critical thinking, and practical problem-solving, within a nurturing and inclusive environment.'
  }
};

router.get('/overview', async (_req, res, next) => {
  try {
    const [
      [events],
      [artists],
      [schedules],
      [sponsors],
      [announcements],
      [stalls],
      [foodItems],
      [campusZones],
      [gallery],
      [settingsRows],
      [statsRows]
    ] = await Promise.all([
      pool.query<any[]>(
        `SELECT e.*,
                (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id AND er.registration_status != 'withdrawn') AS registered_count
         FROM events e
         WHERE e.is_published = 1
         ORDER BY e.category, e.event_day, e.start_time`
      ),
      pool.query<any[]>('SELECT * FROM artists ORDER BY is_featured DESC, id ASC'),
      pool.query<any[]>('SELECT * FROM schedules ORDER BY event_day, id ASC'),
      pool.query<any[]>(
        'SELECT id, name, tier, tagline, website_url, display_order FROM sponsors WHERE is_active = 1 ORDER BY display_order ASC, id ASC'
      ),
      pool.query<any[]>(
        `SELECT id, title, message, priority, target_audience, is_pinned, created_at
         FROM announcements
         WHERE target_audience IN ('all', 'students')
         ORDER BY is_pinned DESC, created_at DESC
         LIMIT 15`
      ),
      pool.query<any[]>('SELECT * FROM food_stalls WHERE is_active = 1 ORDER BY id ASC'),
      pool.query<any[]>(
        'SELECT fi.*, fs.name AS stall_name FROM food_items fi JOIN food_stalls fs ON fs.id = fi.stall_id WHERE fs.is_active = 1 ORDER BY fi.stall_id, fi.id'
      ),
      pool.query<any[]>('SELECT * FROM campus_zones WHERE is_active = 1 ORDER BY id ASC'),
      pool.query<any[]>(
        'SELECT * FROM gallery_items WHERE is_published = 1 ORDER BY created_at DESC'
      ),
      pool.query<any[]>('SELECT setting_key, setting_value FROM fest_settings'),
      pool.query<any[]>(
        `SELECT
          (SELECT COUNT(*) FROM students WHERE activation_status = 'activated') AS activated_participants,
          (SELECT COUNT(*) FROM events WHERE is_published = 1) AS total_events,
          (SELECT COUNT(*) FROM food_stalls WHERE is_active = 1) AS total_stalls,
          (SELECT COUNT(*) FROM attendance WHERE access_slot = 'star_night') AS star_night_checked_in`
      )
    ]);

    const settings: Record<string, string> = {};
    for (const row of settingsRows) {
      settings[row.setting_key] = row.setting_value;
    }

    res.json({
      info: OFFICIAL_COLLEGE_INFO,
      settings,
      stats: statsRows[0],
      events,
      artists,
      schedules,
      sponsors,
      announcements,
      stalls,
      foodItems,
      campusZones,
      gallery
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leaderboards', async (_req, res, next) => {
  try {
    const [rows] = await pool.query<any[]>(
      `SELECT er.event_id, e.title AS event_title, e.category,
              s.participant_id, u.name AS participant_name, s.department,
              t.team_name, er.score, er.rank_position
       FROM event_registrations er
       JOIN events e ON e.id = er.event_id
       JOIN students s ON s.id = er.student_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN teams t ON t.id = er.team_id
       WHERE er.score IS NOT NULL OR er.rank_position IS NOT NULL
       ORDER BY e.id ASC, COALESCE(er.rank_position, 999) ASC, er.score DESC`
    );
    res.json({ leaderboards: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
