-- FESTORA 2027 - Normalized MySQL / MariaDB Schema
-- Official Institution: Government Polytechnic Bansdeeh, Ballia, UP (gpballia.com)

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(24) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM(
    'super_admin',
    'event_coordinator',
    'finance_manager',
    'food_vendor',
    'gate_volunteer',
    'registration_manager',
    'cultural_team',
    'technical_team',
    'student'
  ) NOT NULL DEFAULT 'student',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  participant_id VARCHAR(32) NOT NULL,
  roll_number VARCHAR(64) NULL,
  college_name VARCHAR(180) NOT NULL DEFAULT 'Government Polytechnic Bansdeeh, Ballia',
  department VARCHAR(120) NOT NULL,
  year_of_study VARCHAR(32) NOT NULL,
  city VARCHAR(80) NULL,
  pass_tier ENUM('standard', 'vip', 'all_access') NOT NULL DEFAULT 'standard',
  activation_status ENUM('pending', 'activated', 'suspended') NOT NULL DEFAULT 'activated',
  food_token_balance INT NOT NULL DEFAULT 0,
  emergency_contact VARCHAR(32) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_students_user_id (user_id),
  UNIQUE KEY uq_students_participant_id (participant_id),
  INDEX idx_students_department (department),
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activation_codes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code_hash CHAR(64) NOT NULL,
  code_mask VARCHAR(40) NOT NULL,
  batch_label VARCHAR(80) NOT NULL DEFAULT 'GENERAL-2027',
  pass_tier ENUM('standard', 'vip', 'all_access') NOT NULL DEFAULT 'standard',
  entitlement_tokens INT NOT NULL DEFAULT 2,
  benefits_json TEXT NOT NULL,
  day1_access TINYINT(1) NOT NULL DEFAULT 1,
  day2_access TINYINT(1) NOT NULL DEFAULT 1,
  star_night_access TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('unused', 'used', 'blocked', 'revoked') NOT NULL DEFAULT 'unused',
  assigned_name VARCHAR(120) NULL,
  assigned_phone VARCHAR(24) NULL,
  assigned_email VARCHAR(160) NULL,
  payment_reference VARCHAR(80) NULL,
  payment_verified TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT UNSIGNED NULL,
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_activation_code_hash (code_hash),
  INDEX idx_activation_status (status),
  INDEX idx_activation_batch (batch_label),
  CONSTRAINT fk_activation_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS code_activations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  activation_code_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  activated_ip VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  activated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_code_activations_code (activation_code_id),
  INDEX idx_code_activations_student (student_id),
  CONSTRAINT fk_ca_code FOREIGN KEY (activation_code_id) REFERENCES activation_codes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ca_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_ca_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS participant_benefits (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  benefit_code VARCHAR(64) NOT NULL,
  title VARCHAR(140) NOT NULL,
  description VARCHAR(255) NULL,
  quantity_total INT NOT NULL DEFAULT 1,
  quantity_used INT NOT NULL DEFAULT 0,
  status ENUM('active', 'exhausted', 'revoked') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_benefits_student (student_id),
  CONSTRAINT fk_pb_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(100) NOT NULL,
  title VARCHAR(140) NOT NULL,
  category ENUM('cultural', 'technical') NOT NULL,
  description TEXT NOT NULL,
  rules TEXT NOT NULL,
  venue VARCHAR(140) NOT NULL,
  event_day ENUM('day_1', 'day_2') NOT NULL DEFAULT 'day_1',
  start_time VARCHAR(32) NOT NULL,
  end_time VARCHAR(32) NOT NULL,
  participation_type ENUM('individual', 'team', 'both') NOT NULL DEFAULT 'individual',
  min_team_size INT NOT NULL DEFAULT 1,
  max_team_size INT NOT NULL DEFAULT 1,
  max_participants INT NOT NULL DEFAULT 100,
  coordinator_id INT UNSIGNED NULL,
  coordinator_name VARCHAR(120) NULL,
  coordinator_phone VARCHAR(24) NULL,
  prize_summary VARCHAR(200) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_events_slug (slug),
  INDEX idx_events_category (category),
  INDEX idx_events_day (event_day),
  CONSTRAINT fk_events_coordinator FOREIGN KEY (coordinator_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS teams (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id INT UNSIGNED NOT NULL,
  team_name VARCHAR(120) NOT NULL,
  team_code VARCHAR(32) NOT NULL,
  captain_student_id INT UNSIGNED NOT NULL,
  status ENUM('forming', 'confirmed', 'disqualified') NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_teams_code (team_code),
  INDEX idx_teams_event (event_id),
  CONSTRAINT fk_teams_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_teams_captain FOREIGN KEY (captain_student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_registrations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  team_id INT UNSIGNED NULL,
  registration_status ENUM('registered', 'checked_in', 'withdrawn', 'disqualified') NOT NULL DEFAULT 'registered',
  attendance_marked TINYINT(1) NOT NULL DEFAULT 0,
  attendance_at DATETIME NULL,
  score DECIMAL(6,2) NULL,
  rank_position INT NULL,
  remarks VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event_reg_student (event_id, student_id),
  INDEX idx_event_reg_student (student_id),
  INDEX idx_event_reg_team (team_id),
  CONSTRAINT fk_er_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_er_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_er_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_stalls (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(32) NOT NULL,
  cuisine_type VARCHAR(80) NOT NULL,
  location_zone VARCHAR(100) NOT NULL DEFAULT 'Central Food Court',
  description VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_food_stalls_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  stall_id INT UNSIGNED NOT NULL,
  business_name VARCHAR(140) NOT NULL,
  contact_phone VARCHAR(24) NULL,
  is_approved TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vendors_user (user_id),
  INDEX idx_vendors_stall (stall_id),
  CONSTRAINT fk_vendors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_vendors_stall FOREIGN KEY (stall_id) REFERENCES food_stalls(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  stall_id INT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'Snacks',
  price_inr DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  token_cost INT NOT NULL DEFAULT 1,
  stock_qty INT NOT NULL DEFAULT 100,
  is_veg TINYINT(1) NOT NULL DEFAULT 1,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_food_items_stall (stall_id),
  CONSTRAINT fk_fi_stall FOREIGN KEY (stall_id) REFERENCES food_stalls(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_orders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  stall_id INT UNSIGNED NOT NULL,
  total_tokens INT NOT NULL DEFAULT 0,
  total_inr DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  payment_source ENUM('prepaid_entitlement', 'approved_addon') NOT NULL DEFAULT 'prepaid_entitlement',
  status ENUM('reserved', 'partially_redeemed', 'collected', 'cancelled') NOT NULL DEFAULT 'reserved',
  collected_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_food_orders_number (order_number),
  INDEX idx_food_orders_student (student_id),
  INDEX idx_food_orders_stall (stall_id),
  CONSTRAINT fk_fo_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_fo_stall FOREIGN KEY (stall_id) REFERENCES food_stalls(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_order_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  food_item_id INT UNSIGNED NOT NULL,
  item_name VARCHAR(120) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  token_cost_each INT NOT NULL DEFAULT 1,
  subtotal_tokens INT NOT NULL DEFAULT 1,
  INDEX idx_foi_order (order_id),
  CONSTRAINT fk_foi_order FOREIGN KEY (order_id) REFERENCES food_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_foi_item FOREIGN KEY (food_item_id) REFERENCES food_items(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_code VARCHAR(48) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  stall_id INT UNSIGNED NULL,
  order_id INT UNSIGNED NULL,
  token_value INT NOT NULL DEFAULT 1,
  status ENUM('available', 'reserved', 'redeemed', 'expired', 'revoked') NOT NULL DEFAULT 'available',
  qr_payload TEXT NOT NULL,
  reserved_at DATETIME NULL,
  redeemed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_food_tokens_code (token_code),
  UNIQUE KEY uq_food_tokens_hash (token_hash),
  INDEX idx_food_tokens_student (student_id),
  INDEX idx_food_tokens_status (status),
  CONSTRAINT fk_ft_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_ft_stall FOREIGN KEY (stall_id) REFERENCES food_stalls(id) ON DELETE SET NULL,
  CONSTRAINT fk_ft_order FOREIGN KEY (order_id) REFERENCES food_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS token_redemptions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  food_token_id INT UNSIGNED NOT NULL,
  order_id INT UNSIGNED NULL,
  vendor_id INT UNSIGNED NOT NULL,
  stall_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  redeemed_by_user_id INT UNSIGNED NOT NULL,
  notes VARCHAR(255) NULL,
  redeemed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tr_token (food_token_id),
  INDEX idx_tr_stall (stall_id),
  INDEX idx_tr_vendor (vendor_id),
  CONSTRAINT fk_tr_token FOREIGN KEY (food_token_id) REFERENCES food_tokens(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tr_order FOREIGN KEY (order_id) REFERENCES food_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_tr_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tr_stall FOREIGN KEY (stall_id) REFERENCES food_stalls(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tr_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_tr_user FOREIGN KEY (redeemed_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS entry_passes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pass_code VARCHAR(40) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  qr_payload TEXT NOT NULL,
  qr_signature VARCHAR(128) NOT NULL,
  day1_allowed TINYINT(1) NOT NULL DEFAULT 1,
  day2_allowed TINYINT(1) NOT NULL DEFAULT 1,
  star_night_allowed TINYINT(1) NOT NULL DEFAULT 1,
  pass_category ENUM('standard', 'vip', 'all_access') NOT NULL DEFAULT 'standard',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_entry_passes_code (pass_code),
  UNIQUE KEY uq_entry_passes_student (student_id),
  CONSTRAINT fk_ep_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entry_pass_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  access_slot ENUM('day_1', 'day_2', 'star_night') NOT NULL,
  gate_name VARCHAR(80) NOT NULL DEFAULT 'Main Campus Gate',
  scanned_by_user_id INT UNSIGNED NOT NULL,
  scan_mode ENUM('online', 'offline_sync') NOT NULL DEFAULT 'online',
  client_scan_id VARCHAR(80) NULL,
  checked_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_attendance_slot (student_id, access_slot),
  INDEX idx_attendance_slot (access_slot),
  CONSTRAINT fk_att_pass FOREIGN KEY (entry_pass_id) REFERENCES entry_passes(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_scanner FOREIGN KEY (scanned_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS volunteers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(24) NOT NULL,
  department VARCHAR(100) NOT NULL,
  assigned_duty VARCHAR(120) NOT NULL,
  assigned_zone VARCHAR(100) NOT NULL,
  shift_label VARCHAR(80) NOT NULL,
  attendance_status ENUM('scheduled', 'present', 'absent', 'relieved') NOT NULL DEFAULT 'scheduled',
  checked_in_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_volunteers_zone (assigned_zone),
  CONSTRAINT fk_vol_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schedules (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  category ENUM('cultural', 'technical', 'star_night', 'general') NOT NULL,
  event_day ENUM('day_1', 'day_2') NOT NULL,
  start_time VARCHAR(32) NOT NULL,
  end_time VARCHAR(32) NOT NULL,
  venue VARCHAR(140) NOT NULL,
  speaker_or_artist VARCHAR(140) NULL,
  description TEXT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('scheduled', 'live', 'completed', 'tbd') NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_schedules_day (event_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sponsors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  tier ENUM('title', 'platinum', 'gold', 'silver', 'community') NOT NULL DEFAULT 'gold',
  tagline VARCHAR(200) NULL,
  website_url VARCHAR(255) NULL,
  contribution_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('pledged', 'partial', 'received') NOT NULL DEFAULT 'pledged',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  priority ENUM('normal', 'important', 'urgent') NOT NULL DEFAULT 'normal',
  target_audience ENUM('all', 'students', 'staff', 'vendors') NOT NULL DEFAULT 'all',
  created_by INT UNSIGNED NULL,
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ann_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS certificates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  certificate_number VARCHAR(48) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  event_id INT UNSIGNED NULL,
  certificate_type ENUM('participation', 'merit', 'winner', 'volunteer') NOT NULL DEFAULT 'participation',
  title VARCHAR(180) NOT NULL,
  award_position VARCHAR(60) NULL,
  issued_by INT UNSIGNED NULL,
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cert_number (certificate_number),
  INDEX idx_cert_student (student_id),
  CONSTRAINT fk_cert_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_cert_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL,
  CONSTRAINT fk_cert_issuer FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_reference VARCHAR(64) NOT NULL,
  student_id INT UNSIGNED NULL,
  activation_code_id INT UNSIGNED NULL,
  payer_name VARCHAR(120) NOT NULL,
  payer_phone VARCHAR(24) NULL,
  amount_inr DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_mode ENUM('offline_cash', 'college_counter', 'upi_verified', 'sponsor_transfer') NOT NULL DEFAULT 'college_counter',
  verification_status ENUM('pending', 'verified', 'rejected', 'refunded') NOT NULL DEFAULT 'pending',
  verified_by INT UNSIGNED NULL,
  refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  refund_reason VARCHAR(255) NULL,
  notes VARCHAR(255) NULL,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tx_receipt (receipt_reference),
  INDEX idx_tx_status (verification_status),
  CONSTRAINT fk_tx_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_code FOREIGN KEY (activation_code_id) REFERENCES activation_codes(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  vendor_or_payee VARCHAR(140) NOT NULL,
  amount_inr DECIMAL(12,2) NOT NULL,
  payment_status ENUM('pending', 'approved', 'paid') NOT NULL DEFAULT 'pending',
  bill_reference VARCHAR(80) NULL,
  recorded_by INT UNSIGNED NULL,
  incurred_on DATE NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_exp_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  actor_role VARCHAR(40) NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(64) NULL,
  ip_address VARCHAR(64) NULL,
  metadata_json TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_action (action),
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Supporting tables for Star Night Artists, Gallery, Campus Map, Lost & Found, Help Desk, Feedback, Settings
CREATE TABLE IF NOT EXISTS artists (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  role_title VARCHAR(120) NOT NULL,
  performance_date VARCHAR(60) NOT NULL DEFAULT '14 February 2027',
  stage_name VARCHAR(120) NOT NULL DEFAULT 'Main Star Night Arena',
  slot_label VARCHAR(80) NOT NULL DEFAULT 'To Be Announced by Organizers',
  status_note VARCHAR(255) NULL,
  bio TEXT NOT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS gallery_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(140) NOT NULL,
  media_type ENUM('photo', 'video') NOT NULL DEFAULT 'photo',
  category VARCHAR(60) NOT NULL DEFAULT 'Campus',
  media_url VARCHAR(500) NOT NULL,
  caption VARCHAR(255) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lost_and_found (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  item_type ENUM('lost', 'found') NOT NULL,
  title VARCHAR(140) NOT NULL,
  description TEXT NOT NULL,
  location VARCHAR(140) NOT NULL,
  contact_name VARCHAR(120) NOT NULL,
  contact_phone VARCHAR(24) NOT NULL,
  status ENUM('open', 'claimed', 'resolved') NOT NULL DEFAULT 'open',
  reported_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lf_user FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS help_desk_tickets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_code VARCHAR(32) NOT NULL,
  requester_name VARCHAR(120) NOT NULL,
  requester_contact VARCHAR(120) NOT NULL,
  category VARCHAR(60) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('open', 'in_progress', 'resolved') NOT NULL DEFAULT 'open',
  admin_reply TEXT NULL,
  user_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ticket_code (ticket_code),
  CONSTRAINT fk_hd_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  rating TINYINT UNSIGNED NOT NULL DEFAULT 5,
  category VARCHAR(60) NOT NULL DEFAULT 'Overall Experience',
  comment TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fb_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS campus_zones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  zone_code VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  zone_type VARCHAR(60) NOT NULL,
  description VARCHAR(255) NOT NULL,
  map_x DECIMAL(5,2) NOT NULL,
  map_y DECIMAL(5,2) NOT NULL,
  capacity INT NOT NULL DEFAULT 200,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_zone_code (zone_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fest_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_fs_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
