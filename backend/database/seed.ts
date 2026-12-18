import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import {
  generatePlainActivationCode,
  hashActivationCode,
  hashPassword,
  hashToken,
  maskActivationCode,
  signQrPayload
} from '../src/services/crypto.js';

const __filename = fileURLToPath(import.meta.url);

export async function runSeed(): Promise<void> {
  await withTransaction(async (conn) => {
    // 1. Seed staff & role users (idempotent by email)
    const staffAccounts: Array<{
      name: string;
      email: string;
      phone: string;
      password: string;
      role: string;
    }> = [
      {
        name: 'FESTORA Super Admin',
        email: 'admin@festora2027.in',
        phone: '+91-9671356324',
        password: 'Admin@Festora2027',
        role: 'super_admin'
      },
      {
        name: 'Dr. R. K. Verma (Coordinator)',
        email: 'coordinator@festora2027.in',
        phone: '+91-9839001101',
        password: 'Staff@Festora2027',
        role: 'event_coordinator'
      },
      {
        name: 'Anurag Tiwari (Finance)',
        email: 'finance@festora2027.in',
        phone: '+91-9839001102',
        password: 'Staff@Festora2027',
        role: 'finance_manager'
      },
      {
        name: 'Banaras Chaat Vendor',
        email: 'vendor1@festora2027.in',
        phone: '+91-9839001103',
        password: 'Vendor@Festora2027',
        role: 'food_vendor'
      },
      {
        name: 'Campus Bytes Vendor',
        email: 'vendor2@festora2027.in',
        phone: '+91-9839001104',
        password: 'Vendor@Festora2027',
        role: 'food_vendor'
      },
      {
        name: 'Main Gate Volunteer Lead',
        email: 'gate@festora2027.in',
        phone: '+91-9839001105',
        password: 'Gate@Festora2027',
        role: 'gate_volunteer'
      },
      {
        name: 'Registration Desk Lead',
        email: 'reg@festora2027.in',
        phone: '+91-9839001106',
        password: 'Staff@Festora2027',
        role: 'registration_manager'
      },
      {
        name: 'Cultural Committee Lead',
        email: 'cultural@festora2027.in',
        phone: '+91-9839001107',
        password: 'Staff@Festora2027',
        role: 'cultural_team'
      },
      {
        name: 'Technical Committee Lead',
        email: 'tech@festora2027.in',
        phone: '+91-9839001108',
        password: 'Staff@Festora2027',
        role: 'technical_team'
      }
    ];

    const userIdByEmail: Record<string, number> = {};
    for (const acc of staffAccounts) {
      const [existing] = await conn.query<any[]>(
        'SELECT id FROM users WHERE email = ?',
        [acc.email]
      );
      if (existing.length > 0) {
        userIdByEmail[acc.email] = existing[0].id;
      } else {
        const pwHash = await hashPassword(acc.password);
        const [res] = await conn.query<any>(
          `INSERT INTO users (name, email, phone, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [acc.name, acc.email, acc.phone, pwHash, acc.role]
        );
        userIdByEmail[acc.email] = res.insertId;
      }
    }

    const adminId = userIdByEmail['admin@festora2027.in'];

    // 2. Seed sample activated student account (FST27-0001) so portal & scanner can be tested immediately
    let sampleStudentUserId: number;
    const [existingSampleUser] = await conn.query<any[]>(
      'SELECT id FROM users WHERE email = ?',
      ['aarav.student@festora2027.in']
    );
    if (existingSampleUser.length > 0) {
      sampleStudentUserId = existingSampleUser[0].id;
    } else {
      const studentPwHash = await hashPassword('Student@Festora2027');
      const [uRes] = await conn.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, 'student', 1)`,
        ['Aarav Pratap Singh', 'aarav.student@festora2027.in', '+91-9123456780', studentPwHash]
      );
      sampleStudentUserId = uRes.insertId;
    }

    const [existingStudent] = await conn.query<any[]>(
      'SELECT id FROM students WHERE user_id = ?',
      [sampleStudentUserId]
    );
    let sampleStudentId: number;
    if (existingStudent.length > 0) {
      sampleStudentId = existingStudent[0].id;
    } else {
      const [sRes] = await conn.query<any>(
        `INSERT INTO students
          (user_id, participant_id, roll_number, college_name, department, year_of_study, city, pass_tier, activation_status, food_token_balance, emergency_contact)
         VALUES (?, 'FST27-0001', 'GPB-CSE-2025-014', 'Government Polytechnic Bansdeeh, Ballia', 'Computer Science & Engineering', '2nd Year', 'Ballia', 'all_access', 'activated', 4, '+91-9123456789')`,
        [sampleStudentUserId]
      );
      sampleStudentId = sRes.insertId;

      const passCode = 'PASS-FST27-0001';
      const signedPass = signQrPayload({
        type: 'ENTRY_PASS',
        passCode,
        participantId: 'FST27-0001',
        studentId: sampleStudentId,
        passCategory: 'all_access',
        day1: true,
        day2: true,
        starNight: true
      });
      await conn.query(
        `INSERT INTO entry_passes
          (pass_code, student_id, qr_payload, qr_signature, day1_allowed, day2_allowed, star_night_allowed, pass_category, is_active)
         VALUES (?, ?, ?, ?, 1, 1, 1, 'all_access', 1)`,
        [passCode, sampleStudentId, signedPass.payload, signedPass.signature]
      );

      await conn.query(
        `INSERT INTO participant_benefits (student_id, benefit_code, title, description, quantity_total, quantity_used, status)
         VALUES
          (?, 'ENTRY_ALL_DAYS', 'Day 1 & Day 2 Campus Access', 'Full entry to Cultural & Technical venues (13-14 Feb 2027)', 2, 0, 'active'),
          (?, 'STAR_NIGHT_ACCESS', 'Star Night Concert Access', 'Entry to 14 Feb 2027 Star Night featuring Aastha Singh & Kallu', 1, 0, 'active'),
          (?, 'FOOD_ENTITLEMENT', 'Prepaid Food Court Meal Tokens', '4 digital food tokens redeemable at approved campus stalls', 4, 0, 'active'),
          (?, 'FEST_KIT', 'Official Welcome Kit & ID Lanyard', 'Collectible FESTORA 2027 wristband and brochure at Registration Desk', 1, 0, 'active')`,
        [sampleStudentId, sampleStudentId, sampleStudentId, sampleStudentId]
      );

      for (let i = 1; i <= 4; i++) {
        const tokenCode = `FTK-0001-${String(i).padStart(2, '0')}`;
        const signedTok = signQrPayload({
          type: 'FOOD_TOKEN',
          tokenCode,
          studentId: sampleStudentId,
          participantId: 'FST27-0001',
          value: 1
        });
        await conn.query(
          `INSERT INTO food_tokens (token_code, token_hash, student_id, token_value, status, qr_payload)
           VALUES (?, ?, ?, 1, 'available', ?)`,
          [tokenCode, hashToken(tokenCode), sampleStudentId, signedTok.payload]
        );
      }

      await conn.query(
        `INSERT INTO transactions
          (receipt_reference, student_id, payer_name, payer_phone, amount_inr, payment_mode, verification_status, verified_by, notes)
         VALUES ('GPB-OFFLINE-2027-0001', ?, 'Aarav Pratap Singh', '+91-9123456780', 499.00, 'college_counter', 'verified', ?, 'Prepaid college counter receipt verified')`,
        [sampleStudentId, adminId]
      );
    }

    // 3. Local Development Demo Activation Code "1234" ONLY when not production & ENABLE_DEMO_SEED=true
    if (env.nodeEnv !== 'production' && env.enableDemoSeed) {
      const demoHash = hashActivationCode('1234');
      const [existingDemo] = await conn.query<any[]>(
        'SELECT id FROM activation_codes WHERE code_hash = ?',
        [demoHash]
      );
      if (existingDemo.length === 0) {
        const benefits = JSON.stringify([
          { code: 'ENTRY_ALL_DAYS', title: 'Day 1 & Day 2 Full Fest Access', qty: 2 },
          { code: 'STAR_NIGHT_ACCESS', title: 'Star Night Pass (14 Feb 2027)', qty: 1 },
          { code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Court Tokens', qty: 4 },
          { code: 'FEST_KIT', title: 'Official FESTORA 2027 Welcome Kit', qty: 1 }
        ]);
        await conn.query(
          `INSERT INTO activation_codes
            (code_hash, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json, day1_access, day2_access, star_night_access, status, assigned_name, payment_reference, payment_verified, created_by)
           VALUES (?, 'DEV-1234', 'LOCAL-DEV-DEMO', 'all_access', 4, ?, 1, 1, 1, 'unused', 'Local Dev Demo Participant', 'DEMO-PREPAID-1234', 1, ?)`,
          [demoHash, benefits, adminId]
        );
      }
    }

    // Seed 5 realistic unused batch codes if table has < 3 entries
    const [codeCountRows] = await conn.query<any[]>(
      'SELECT COUNT(*) AS cnt FROM activation_codes'
    );
    if (codeCountRows[0].cnt < 3) {
      const defaultBenefits = JSON.stringify([
        { code: 'ENTRY_ALL_DAYS', title: 'Day 1 & Day 2 Campus Access', qty: 2 },
        { code: 'STAR_NIGHT_ACCESS', title: 'Star Night Entry Pass', qty: 1 },
        { code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Court Tokens', qty: 3 }
      ]);
      for (let i = 1; i <= 5; i++) {
        const plain = generatePlainActivationCode('GPB27');
        await conn.query(
          `INSERT INTO activation_codes
            (code_hash, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json, day1_access, day2_access, star_night_access, status, payment_reference, payment_verified, created_by)
           VALUES (?, ?, 'BATCH-INIT-01', 'standard', 3, ?, 1, 1, 1, 'unused', ?, 1, ?)`,
          [hashActivationCode(plain), maskActivationCode(plain), defaultBenefits, `RCPT-INIT-${1000 + i}`, adminId]
        );
      }
    }

    // 4. Cultural & Technical Events (all 11 required events)
    const culturalCoord = userIdByEmail['cultural@festora2027.in'];
    const techCoord = userIdByEmail['tech@festora2027.in'];

    const eventsData = [
      {
        slug: 'solo-dance',
        title: 'Solo Dance',
        category: 'cultural',
        description: 'Express rhythm, choreography, and stage command on the Main Cultural Stage.',
        rules: 'Time limit: 3 to 4 minutes. Submit audio track in MP3 format 2 hours prior. Props allowed with prior safety approval.',
        venue: 'Main Cultural Arena',
        event_day: 'day_1',
        start_time: '11:30 AM',
        end_time: '01:30 PM',
        participation_type: 'individual',
        min_team_size: 1,
        max_team_size: 1,
        max_participants: 60,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Trophy + Merit Certificate + Winner Recognition'
      },
      {
        slug: 'group-dance',
        title: 'Group Dance',
        category: 'cultural',
        description: 'Synchronized team choreography blending folk, classical, hip-hop, and contemporary styles.',
        rules: 'Team size: 4 to 10 participants. Performance duration: 5 to 7 minutes. All members must hold valid activated FESTORA 2027 passes.',
        venue: 'Main Cultural Arena',
        event_day: 'day_1',
        start_time: '02:30 PM',
        end_time: '04:30 PM',
        participation_type: 'team',
        min_team_size: 4,
        max_team_size: 10,
        max_participants: 120,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Championship Trophy + Merit Certificates'
      },
      {
        slug: 'singing',
        title: 'Singing',
        category: 'cultural',
        description: 'Solo vocal showcase across classical, Bollywood, folk, and acoustic genres.',
        rules: 'Time limit: 4 minutes. Karaoke backing track or one acoustic instrument permitted.',
        venue: 'Seminar Auditorium',
        event_day: 'day_1',
        start_time: '12:00 PM',
        end_time: '02:00 PM',
        participation_type: 'individual',
        min_team_size: 1,
        max_team_size: 1,
        max_participants: 50,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Best Vocalist Trophy + Certificates'
      },
      {
        slug: 'fashion-show',
        title: 'Fashion Show',
        category: 'cultural',
        description: 'Runway showcase celebrating design craftsmanship, sustainability, and stage confidence.',
        rules: 'Individual or team entries (up to 8 members). Decorum and college dress guidelines strictly enforced.',
        venue: 'Main Cultural Arena',
        event_day: 'day_2',
        start_time: '02:00 PM',
        end_time: '04:00 PM',
        participation_type: 'both',
        min_team_size: 1,
        max_team_size: 8,
        max_participants: 80,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Best Ensemble & Runway Titles + Certificates'
      },
      {
        slug: 'drama',
        title: 'Drama',
        category: 'cultural',
        description: 'Stage play and nukkad natak highlighting social themes, comedy, and dramatic storytelling.',
        rules: 'Team size: 4 to 12 members. Maximum stage time: 10 minutes including setup.',
        venue: 'Open Amphitheatre',
        event_day: 'day_2',
        start_time: '11:00 AM',
        end_time: '01:30 PM',
        participation_type: 'team',
        min_team_size: 4,
        max_team_size: 12,
        max_participants: 100,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Best Play Trophy + Best Actor Certificate'
      },
      {
        slug: 'poetry',
        title: 'Poetry',
        category: 'cultural',
        description: 'Original Hindi, English, and Bhojpuri poetry recitation celebrating campus creativity.',
        rules: 'Original compositions only. Maximum recitation time: 4 minutes.',
        venue: 'Seminar Auditorium',
        event_day: 'day_2',
        start_time: '10:30 AM',
        end_time: '12:30 PM',
        participation_type: 'individual',
        min_team_size: 1,
        max_team_size: 1,
        max_participants: 50,
        coordinator_id: culturalCoord,
        coordinator_name: 'Cultural Committee Lead',
        coordinator_phone: '+91-9839001107',
        prize_summary: 'Literary Excellence Trophy + Certificates'
      },
      {
        slug: 'coding',
        title: 'Coding',
        category: 'technical',
        description: 'Algorithmic problem solving and rapid debugging challenge in C, C++, Python, or Java.',
        rules: 'Individual contest. 90 minutes duration. Internet and AI code-assist tools prohibited during the contest window.',
        venue: 'CSE Computer Lab 1',
        event_day: 'day_1',
        start_time: '10:30 AM',
        end_time: '12:30 PM',
        participation_type: 'individual',
        min_team_size: 1,
        max_team_size: 1,
        max_participants: 80,
        coordinator_id: techCoord,
        coordinator_name: 'Technical Committee Lead',
        coordinator_phone: '+91-9839001108',
        prize_summary: 'Code Champion Trophy + Merit Certificates'
      },
      {
        slug: 'robotics',
        title: 'Robotics',
        category: 'technical',
        description: 'Autonomous line-follower and obstacle-course robotics showdown.',
        rules: 'Teams of 2 to 4 students. Bot dimensions max 25x25x25 cm, max 12V battery supply.',
        venue: 'Mechanical Workshop Arena',
        event_day: 'day_1',
        start_time: '01:30 PM',
        end_time: '04:00 PM',
        participation_type: 'team',
        min_team_size: 2,
        max_team_size: 4,
        max_participants: 80,
        coordinator_id: techCoord,
        coordinator_name: 'Technical Committee Lead',
        coordinator_phone: '+91-9839001108',
        prize_summary: 'Robotics Trophy + Innovation Certificates'
      },
      {
        slug: 'technical-quiz',
        title: 'Technical Quiz',
        category: 'technical',
        description: 'Multi-round rapid-fire quiz spanning engineering fundamentals, computing, electronics, and general tech.',
        rules: 'Teams of 2 participants. Preliminary written screen followed by buzzer finals.',
        venue: 'Academic Block Hall B',
        event_day: 'day_1',
        start_time: '03:00 PM',
        end_time: '04:30 PM',
        participation_type: 'team',
        min_team_size: 2,
        max_team_size: 2,
        max_participants: 80,
        coordinator_id: techCoord,
        coordinator_name: 'Technical Committee Lead',
        coordinator_phone: '+91-9839001108',
        prize_summary: 'Quiz Masters Trophy + Certificates'
      },
      {
        slug: 'project-exhibition',
        title: 'Project Exhibition',
        category: 'technical',
        description: 'Working hardware, IoT, mechanical prototype, and software showcase evaluated by faculty and industry judges.',
        rules: 'Teams of 1 to 4 students. Working model/prototype required on Day 2.',
        venue: 'Innovation Pavilion',
        event_day: 'day_2',
        start_time: '10:00 AM',
        end_time: '02:00 PM',
        participation_type: 'both',
        min_team_size: 1,
        max_team_size: 4,
        max_participants: 100,
        coordinator_id: techCoord,
        coordinator_name: 'Technical Committee Lead',
        coordinator_phone: '+91-9839001108',
        prize_summary: 'Best Engineering Prototype Award + Certificates'
      },
      {
        slug: 'poster-presentation',
        title: 'Poster Presentation',
        category: 'technical',
        description: 'Visual engineering & sustainable technology poster session with 5-minute jury pitch.',
        rules: 'Individual or pairs (max 2). Standard A1/A2 poster format.',
        venue: 'Academic Block Corridor',
        event_day: 'day_2',
        start_time: '11:30 AM',
        end_time: '01:30 PM',
        participation_type: 'both',
        min_team_size: 1,
        max_team_size: 2,
        max_participants: 60,
        coordinator_id: techCoord,
        coordinator_name: 'Technical Committee Lead',
        coordinator_phone: '+91-9839001108',
        prize_summary: 'Best Technical Poster Award + Certificates'
      }
    ];

    const eventIdBySlug: Record<string, number> = {};
    for (const ev of eventsData) {
      const [existingEv] = await conn.query<any[]>(
        'SELECT id FROM events WHERE slug = ?',
        [ev.slug]
      );
      if (existingEv.length > 0) {
        eventIdBySlug[ev.slug] = existingEv[0].id;
      } else {
        const [eRes] = await conn.query<any>(
          `INSERT INTO events
            (slug, title, category, description, rules, venue, event_day, start_time, end_time, participation_type, min_team_size, max_team_size, max_participants, coordinator_id, coordinator_name, coordinator_phone, prize_summary, is_published)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            ev.slug,
            ev.title,
            ev.category,
            ev.description,
            ev.rules,
            ev.venue,
            ev.event_day,
            ev.start_time,
            ev.end_time,
            ev.participation_type,
            ev.min_team_size,
            ev.max_team_size,
            ev.max_participants,
            ev.coordinator_id,
            ev.coordinator_name,
            ev.coordinator_phone,
            ev.prize_summary
          ]
        );
        eventIdBySlug[ev.slug] = eRes.insertId;
      }
    }

    // Register sample student in Coding & issue a sample participation certificate
    const codingEventId = eventIdBySlug['coding'];
    if (codingEventId) {
      const [existingReg] = await conn.query<any[]>(
        'SELECT id FROM event_registrations WHERE event_id = ? AND student_id = ?',
        [codingEventId, sampleStudentId]
      );
      if (existingReg.length === 0) {
        await conn.query(
          `INSERT INTO event_registrations (event_id, student_id, registration_status, score, rank_position)
           VALUES (?, ?, 'registered', 94.50, 1)`,
          [codingEventId, sampleStudentId]
        );
      }

      const [existingCert] = await conn.query<any[]>(
        'SELECT id FROM certificates WHERE certificate_number = ?',
        ['CERT-FST27-DEMO-001']
      );
      if (existingCert.length === 0) {
        await conn.query(
          `INSERT INTO certificates (certificate_number, student_id, event_id, certificate_type, title, award_position, issued_by)
           VALUES ('CERT-FST27-DEMO-001', ?, ?, 'merit', 'FESTORA 2027 Coding Challenge', '1st Place (Preview)', ?)`,
          [sampleStudentId, codingEventId, adminId]
        );
      }
    }

    // 5. Food Stalls, Vendors & Food Items
    const stallsSeed = [
      {
        code: 'STALL-CHAAT',
        name: 'Banaras Chaat & Chai Junction',
        cuisine_type: 'Street Food & Hot Beverages',
        location_zone: 'Central Food Court - Bay A',
        description: 'Freshly prepared samosas, aloo tikki chaat, kulhad chai, and masala lemonade.',
        vendorEmail: 'vendor1@festora2027.in',
        vendorBusiness: 'Banaras Heritage Foods',
        items: [
          { name: 'Aloo Tikki Chaat Plate', category: 'Chaat', price_inr: 60, token_cost: 1, stock_qty: 180, is_veg: 1 },
          { name: 'Samosa Duo & Chutney', category: 'Snacks', price_inr: 40, token_cost: 1, stock_qty: 240, is_veg: 1 },
          { name: 'Kulhad Masala Chai + Bun Maska', category: 'Beverages', price_inr: 50, token_cost: 1, stock_qty: 220, is_veg: 1 }
        ]
      },
      {
        code: 'STALL-BYTES',
        name: 'Campus Bytes Grill & Rolls',
        cuisine_type: 'Rolls, Momos & Shakes',
        location_zone: 'Central Food Court - Bay B',
        description: 'Paneer tikka kathi rolls, steamed veg momos, and cold coffee.',
        vendorEmail: 'vendor2@festora2027.in',
        vendorBusiness: 'Campus Bytes Hospitality',
        items: [
          { name: 'Paneer Tikka Kathi Roll', category: 'Rolls', price_inr: 90, token_cost: 2, stock_qty: 140, is_veg: 1 },
          { name: 'Veg Steamed Momos (8 pcs)', category: 'Snacks', price_inr: 60, token_cost: 1, stock_qty: 180, is_veg: 1 },
          { name: 'Iced Cold Coffee', category: 'Beverages', price_inr: 60, token_cost: 1, stock_qty: 160, is_veg: 1 }
        ]
      },
      {
        code: 'STALL-SWEETS',
        name: 'Bansdih Refreshments & Thali',
        cuisine_type: 'Meals & Desserts',
        location_zone: 'Central Food Court - Bay C',
        description: 'Festive mini thali, chole bhature, and chilled lassi.',
        vendorEmail: null,
        vendorBusiness: null,
        items: [
          { name: 'Chole Bhature Combo', category: 'Meals', price_inr: 80, token_cost: 2, stock_qty: 150, is_veg: 1 },
          { name: 'Dry Fruit Sweet Lassi', category: 'Beverages', price_inr: 50, token_cost: 1, stock_qty: 150, is_veg: 1 }
        ]
      }
    ];

    for (const s of stallsSeed) {
      const [existingStall] = await conn.query<any[]>(
        'SELECT id FROM food_stalls WHERE code = ?',
        [s.code]
      );
      let stallId: number;
      if (existingStall.length > 0) {
        stallId = existingStall[0].id;
      } else {
        const [stRes] = await conn.query<any>(
          `INSERT INTO food_stalls (name, code, cuisine_type, location_zone, description, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [s.name, s.code, s.cuisine_type, s.location_zone, s.description]
        );
        stallId = stRes.insertId;

        for (const item of s.items) {
          await conn.query(
            `INSERT INTO food_items (stall_id, name, category, price_inr, token_cost, stock_qty, is_veg, is_available)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            [stallId, item.name, item.category, item.price_inr, item.token_cost, item.stock_qty, item.is_veg]
          );
        }
      }

      if (s.vendorEmail && userIdByEmail[s.vendorEmail]) {
        const vUid = userIdByEmail[s.vendorEmail];
        const [existingVendor] = await conn.query<any[]>(
          'SELECT id FROM vendors WHERE user_id = ?',
          [vUid]
        );
        if (existingVendor.length === 0) {
          await conn.query(
            `INSERT INTO vendors (user_id, stall_id, business_name, contact_phone, is_approved)
             VALUES (?, ?, ?, '+91-9839001103', 1)`,
            [vUid, stallId, s.vendorBusiness || s.name]
          );
        }
      }
    }

    // 6. Star Night Artists (14 February 2027) - Strictly verified details, admin-managed timings
    const [artistCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM artists');
    if (artistCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO artists (name, role_title, performance_date, stage_name, slot_label, status_note, bio, is_featured)
         VALUES
          ('Aastha Singh', 'Star Night Featured Performer', '14 February 2027', 'Main Star Night Arena', 'Evening Schedule Managed by Organizers', 'Official Star Night lineup artist. Exact set timing published by organizers closer to showtime.', 'Featured Star Night performer appearing live at Government Polytechnic Bansdeeh, Ballia on 14 February 2027 as part of FESTORA 2027.', 1),
          ('Kallu', 'Star Night Headliner Singer & Performer', '14 February 2027', 'Main Star Night Arena', 'Evening Schedule Managed by Organizers', 'Official Star Night headliner. Exact set timing published by organizers closer to showtime.', 'Popular Bhojpuri singer and live stage performer headlining FESTORA 2027 Star Night on 14 February 2027 at Government Polytechnic Bansdeeh, Ballia.', 1)`
      );
    }

    // 7. Schedules (Day 1 & Day 2)
    const [schedCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM schedules');
    if (schedCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO schedules (title, category, event_day, start_time, end_time, venue, speaker_or_artist, description, is_featured, status)
         VALUES
          ('Gate Opening & QR Check-In', 'general', 'day_1', '09:00 AM', '10:00 AM', 'Main Campus Gate', 'Registration & Gate Team', 'Participant entry verification, welcome kit pickup, and stall opening.', 0, 'scheduled'),
          ('Inaugural Ceremony & Lamp Lighting', 'general', 'day_1', '10:00 AM', '11:00 AM', 'Main Cultural Arena', 'Principal & Faculty Committee', 'Official opening of FESTORA 2027 at Government Polytechnic Bansdeeh, Ballia.', 1, 'scheduled'),
          ('Coding Challenge', 'technical', 'day_1', '10:30 AM', '12:30 PM', 'CSE Computer Lab 1', 'Technical Committee', 'Algorithmic coding competition.', 0, 'scheduled'),
          ('Solo Dance & Singing Prelims', 'cultural', 'day_1', '11:30 AM', '02:00 PM', 'Main Cultural Arena / Auditorium', 'Cultural Committee', 'Individual music and dance performances.', 0, 'scheduled'),
          ('Robotics Track Challenge', 'technical', 'day_1', '01:30 PM', '04:00 PM', 'Mechanical Workshop Arena', 'Technical Committee', 'Line-follower and obstacle robotics trials.', 0, 'scheduled'),
          ('Group Dance & Technical Quiz Finals', 'cultural', 'day_1', '02:30 PM', '04:45 PM', 'Main Cultural Arena / Hall B', 'Jury Panel', 'Synchronized group dance showcase and quiz finals.', 1, 'scheduled'),
          ('Project Exhibition & Poster Session', 'technical', 'day_2', '10:00 AM', '02:00 PM', 'Innovation Pavilion', 'Faculty & Guest Jury', 'Working prototypes and engineering research posters.', 1, 'scheduled'),
          ('Drama, Poetry & Fashion Show', 'cultural', 'day_2', '10:30 AM', '04:00 PM', 'Amphitheatre & Main Arena', 'Cultural Committee', 'Theatrical, literary, and runway competitions.', 0, 'scheduled'),
          ('Valedictory & Prize Distribution', 'general', 'day_2', '04:15 PM', '05:30 PM', 'Main Cultural Arena', 'Principal & Organizing Committee', 'Award ceremony for Cultural and Technical winners.', 1, 'scheduled'),
          ('Star Night Live Concert: Aastha Singh & Kallu', 'star_night', 'day_2', 'Evening (Admin Confirmed)', 'Night Finale', 'Main Star Night Arena', 'Aastha Singh & Kallu', 'Flagship 14 February 2027 Star Night celebration. Entry via activated QR pass only.', 1, 'scheduled')`
      );
    }

    // 8. Sponsors
    const [spCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM sponsors');
    if (spCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO sponsors (name, tier, tagline, website_url, contribution_amount, payment_status, is_active, display_order)
         VALUES
          ('Prerna Engineering Education Group', 'title', 'Institutional PPP Partner — Empowering Technical Education', 'https://gpballia.com/', 150000.00, 'received', 1, 1),
          ('Purvanchal Tech Solutions', 'platinum', 'Industrial Automation & Lab Partner', 'https://gpballia.com/', 75000.00, 'received', 1, 2),
          ('Ballia Youth Innovation Forum', 'gold', 'Supporting Regional Engineering Talent', NULL, 40000.00, 'partial', 1, 3),
          ('Bansdih Stationers & Print Hub', 'silver', 'Official Print & Certificate Partner', NULL, 20000.00, 'received', 1, 4)`
      );
    }

    // 9. Announcements
    const [annCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM announcements');
    if (annCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO announcements (title, message, priority, target_audience, created_by, is_pinned)
         VALUES
          ('Welcome to FESTORA 2027 — 13 & 14 February 2027', 'Activate your prepaid unique code on the Activation portal to receive your Participant ID, QR Entry Pass, and Food Court meal tokens. No additional payment is required for prepaid codes.', 'important', 'all', ?, 1),
          ('Star Night Entry Guidelines (14 Feb 2027)', 'Star Night featuring Aastha Singh & Kallu requires a valid activated QR pass. Gate scanning opens prior to the evening session as announced by campus coordinators.', 'urgent', 'students', ?, 1),
          ('Technical Project Exhibition Setup', 'All Innovation Pavilion teams must report 45 minutes before judging for power and table allocation.', 'normal', 'students', ?, 0)`,
        [adminId, adminId, adminId]
      );
    }

    // 10. Volunteers
    const [volCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM volunteers');
    if (volCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO volunteers (user_id, name, phone, department, assigned_duty, assigned_zone, shift_label, attendance_status)
         VALUES
          (?, 'Rohit Kumar Yadav', '+91-9839001105', 'Mechanical Engineering', 'Main Gate QR Scanner Lead', 'Entry Gate A', 'Day 1 & 2 (08:30 - 14:00)', 'present'),
          (NULL, 'Priya Verma', '+91-9839002201', 'Computer Science & Engineering', 'Registration & Code Help Desk', 'Admin Block Desk', 'Day 1 (09:00 - 16:00)', 'scheduled'),
          (NULL, 'Saurabh Pandey', '+91-9839002202', 'Electronics & Communication', 'Stage Audio & Star Night Queue Control', 'Main Star Night Arena', 'Day 2 (15:00 - 22:00)', 'scheduled')`,
        [userIdByEmail['gate@festora2027.in']]
      );
    }

    // 11. Campus Zones
    const [zoneCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM campus_zones');
    if (zoneCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO campus_zones (zone_code, name, zone_type, description, map_x, map_y, capacity)
         VALUES
          ('GATE-A', 'Main Campus Entry Gate', 'entry', 'Primary QR pass verification, security check, and offline manifest checkpoint.', 14.00, 78.00, 500),
          ('REG-DESK', 'Registration & Code Help Desk', 'helpdesk', 'Prepaid unique code support, welcome kits, and Lost & Found counter.', 28.00, 62.00, 150),
          ('STAGE-MAIN', 'Main Cultural & Star Night Arena', 'stage', '3D concert stage hosting Inauguration, Dance, Fashion Show, and Star Night (Aastha Singh & Kallu).', 52.00, 28.00, 1500),
          ('TECH-LAB', 'CSE Labs & Innovation Pavilion', 'technical', 'Coding contest, Project Exhibition, Robotics arena, and Technical Quiz.', 76.00, 40.00, 400),
          ('FOOD-COURT', 'Central Digital Food Court', 'food', 'Prepaid digital food token stalls: Banaras Chaat, Campus Bytes, and Bansdih Refreshments.', 45.00, 68.00, 600),
          ('AUDI-SEM', 'Seminar Auditorium', 'cultural', 'Singing, Poetry, and judging panel briefing rooms.', 72.00, 72.00, 300),
          ('MED-HELP', 'First Aid & Emergency Desk', 'emergency', 'Medical support, drinking water station, and campus emergency response.', 22.00, 32.00, 80)`
      );
    }

    // 12. Gallery Items (curated SVG/poster visuals served locally or clean metadata)
    const [galCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM gallery_items');
    if (galCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO gallery_items (title, media_type, category, media_url, caption, is_published)
         VALUES
          ('Main Stage Lighting Concept', 'photo', 'Star Night', '/posters/stage-lighting.svg', 'Cinematic concert stage setup preview for 14 February 2027 Star Night.', 1),
          ('Robotics & Tech Pavilion', 'photo', 'Technical', '/posters/tech-arena.svg', 'Autonomous bots, coding finals, and engineering project demos.', 1),
          ('Cultural Folk & Dance Showcase', 'photo', 'Cultural', '/posters/cultural-night.svg', 'Vibrant performances across Solo Dance, Group Dance, Drama & Fashion.', 1),
          ('Rajkiya Polytechnic Bansdih Campus', 'photo', 'Campus', '/posters/campus-fest.svg', 'Two Days. One Campus. Countless Memories. 13–14 Feb 2027.', 1)`
      );
    }

    // 13. Expenses & Lost and Found
    const [expCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM expenses');
    if (expCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO expenses (title, category, vendor_or_payee, amount_inr, payment_status, bill_reference, recorded_by, incurred_on, notes)
         VALUES
          ('Concert Stage Truss, LED Wall & Sound', 'Stage & Production', 'Purvanchal Sound & Lights', 125000.00, 'approved', 'BILL-STG-001', ?, '2026-12-15', 'Advance booking for Main Star Night Arena'),
          ('Printing of Lanyards, Wristbands & Banners', 'Branding & Print', 'Bansdih Stationers & Print Hub', 24500.00, 'paid', 'BILL-PRT-002', ?, '2026-12-16', 'Participant welcome kit materials')`,
        [adminId, adminId]
      );
    }

    const [lfCnt] = await conn.query<any[]>('SELECT COUNT(*) AS cnt FROM lost_and_found');
    if (lfCnt[0].cnt === 0) {
      await conn.query(
        `INSERT INTO lost_and_found (item_type, title, description, location, contact_name, contact_phone, status)
         VALUES
          ('found', 'College ID Card Holder', 'Blue lanyard found near CSE Lab entrance during rehearsal.', 'CSE Block', 'Registration Desk', '+91-9671356324', 'open')`
      );
    }

    // 14. Fest Settings
    const defaultSettings: Array<[string, string]> = [
      ['fest_name', 'FESTORA 2027'],
      ['fest_dates', '13 & 14 February 2027'],
      ['star_night_date', '14 February 2027'],
      ['star_night_capacity', '1500'],
      ['star_night_vip_enabled', 'true'],
      ['addon_food_purchase_enabled', 'false'],
      ['registration_open', 'true'],
      ['emergency_helpline', '+91-9671356324']
    ];
    for (const [key, val] of defaultSettings) {
      await conn.query(
        `INSERT IGNORE INTO fest_settings (setting_key, setting_value, updated_by) VALUES (?, ?, ?)`,
        [key, val, adminId]
      );
    }
  });

  console.log('[seed] FESTORA 2027 database seeded successfully.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runSeed()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[seed] Failed:', err);
      await pool.end();
      process.exit(1);
    });
}
