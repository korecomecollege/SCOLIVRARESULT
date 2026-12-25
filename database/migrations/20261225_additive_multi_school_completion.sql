-- IMPORTANT: This migration was partially executed against the existing scolivra_results database.
-- DO NOT rerun this file from the beginning. Use
-- database/migrations/20261225_recover_additive_multi_school_completion.sql
-- to safely complete the missing composite indexes and student_progression table.
-- SCOLIVRA additive completion migration for the existing dedicated scolivra_results database.
-- Target: rebuild/multi-school-foundation
-- Run ONCE, only after confirming the selected database is scolivra_results.
-- This migration does not drop tables, delete rows, recreate users, or touch Korecome.
-- TiDB CHECK constraints are disabled in this environment; equivalent validation must
-- be enforced by application code. Foreign-key enforcement is enabled.

ALTER TABLE users
  ADD COLUMN token_version INT UNSIGNED NOT NULL DEFAULT 0,
  ADD UNIQUE KEY uq_users_id_school (id, school_id);

ALTER TABLE subscriptions
  ADD COLUMN payment_date DATE NOT NULL,
  ADD UNIQUE KEY uq_subscription_payment_reference (payment_reference);

ALTER TABLE academic_sessions
  ADD UNIQUE KEY uq_sessions_id_school (id, school_id);

ALTER TABLE classes
  ADD UNIQUE KEY uq_classes_id_school (id, school_id);

ALTER TABLE subjects
  ADD UNIQUE KEY uq_subjects_id_school (id, school_id);

ALTER TABLE students
  ADD UNIQUE KEY uq_students_id_school (id, school_id),
  ADD CONSTRAINT fk_students_class_tenant
    FOREIGN KEY (class_id, school_id) REFERENCES classes (id, school_id);

CREATE TABLE result_access_pins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  term ENUM('first','second','third') NOT NULL,
  pin_hash VARCHAR(255) NOT NULL,
  max_uses TINYINT UNSIGNED NOT NULL DEFAULT 3,
  used_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  last_used_at DATETIME NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_result_pin_lookup (school_id, student_id, session_id, term, revoked_at),
  CONSTRAINT fk_result_pin_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_result_pin_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_result_pin_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_result_pin_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_result_pin_student_tenant FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  CONSTRAINT fk_result_pin_session_tenant FOREIGN KEY (session_id, school_id) REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_result_pin_creator_tenant FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id)
) ENGINE=InnoDB;

ALTER TABLE teacher_assignments
  ADD CONSTRAINT fk_assign_teacher_tenant FOREIGN KEY (teacher_id, school_id) REFERENCES users(id, school_id),
  ADD CONSTRAINT fk_assign_class_tenant FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  ADD CONSTRAINT fk_assign_subject_tenant FOREIGN KEY (subject_id, school_id) REFERENCES subjects(id, school_id);

ALTER TABLE results
  ADD CONSTRAINT fk_results_student_tenant FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  ADD CONSTRAINT fk_results_subject_tenant FOREIGN KEY (subject_id, school_id) REFERENCES subjects(id, school_id),
  ADD CONSTRAINT fk_results_session_tenant FOREIGN KEY (session_id, school_id) REFERENCES academic_sessions(id, school_id),
  ADD CONSTRAINT fk_results_submitter_tenant FOREIGN KEY (submitted_by, school_id) REFERENCES users(id, school_id),
  ADD CONSTRAINT fk_results_approver_tenant FOREIGN KEY (approved_by, school_id) REFERENCES users(id, school_id);

CREATE TABLE assessment_settings (
  school_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  ca_max DECIMAL(5,2) NOT NULL DEFAULT 40,
  exam_max DECIMAL(5,2) NOT NULL DEFAULT 60,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_assessment_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE grade_bands (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  grade_label VARCHAR(8) NOT NULL,
  min_score DECIMAL(5,2) NOT NULL,
  remark VARCHAR(120) NOT NULL,
  UNIQUE KEY uq_grade_label (school_id, grade_label),
  KEY idx_grade_order (school_id, min_score),
  CONSTRAINT fk_grade_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE class_subject_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  is_compulsory BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_class_subject_setting (school_id, class_id, subject_id),
  CONSTRAINT fk_css_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_css_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_css_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT,
  CONSTRAINT fk_css_class_tenant FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  CONSTRAINT fk_css_subject_tenant FOREIGN KEY (subject_id, school_id) REFERENCES subjects(id, school_id)
) ENGINE=InnoDB;

CREATE TABLE class_teachers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_class_teacher (school_id, class_id),
  CONSTRAINT fk_ct_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ct_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ct_teacher FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ct_class_tenant FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  CONSTRAINT fk_ct_teacher_tenant FOREIGN KEY (teacher_id, school_id) REFERENCES users(id, school_id)
) ENGINE=InnoDB;

CREATE TABLE result_comments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  term ENUM('first','second','third') NOT NULL,
  class_teacher_comment VARCHAR(500) NULL,
  principal_comment VARCHAR(500) NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_result_comment (school_id, student_id, session_id, term),
  CONSTRAINT fk_rc_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_rc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_rc_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_rc_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_rc_student_tenant FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  CONSTRAINT fk_rc_session_tenant FOREIGN KEY (session_id, school_id) REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_rc_user_tenant FOREIGN KEY (updated_by, school_id) REFERENCES users(id, school_id)
) ENGINE=InnoDB;

CREATE TABLE report_settings (
  school_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  logo_url VARCHAR(500) NULL,
  motto VARCHAR(240) NULL,
  primary_color CHAR(7) NOT NULL DEFAULT '#174A8B',
  secondary_color CHAR(7) NOT NULL DEFAULT '#D4AF37',
  principal_name VARCHAR(160) NULL,
  footer_text VARCHAR(300) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_report_settings_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE student_enrollments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  enrollment_status ENUM('enrolled','promoted','repeated','graduated') NOT NULL DEFAULT 'enrolled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_session_enrollment (school_id, student_id, session_id),
  KEY idx_enrollment_session_class (school_id, session_id, class_id),
  CONSTRAINT fk_enrollment_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrollment_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrollment_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrollment_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrollment_student_tenant FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  CONSTRAINT fk_enrollment_session_tenant FOREIGN KEY (session_id, school_id) REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_enrollment_class_tenant FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id)
) ENGINE=InnoDB;

CREATE TABLE student_progression (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  from_session_id BIGINT UNSIGNED NOT NULL,
  to_session_id BIGINT UNSIGNED NOT NULL,
  from_class_id BIGINT UNSIGNED NOT NULL,
  to_class_id BIGINT UNSIGNED NULL,
  decision ENUM('promoted','repeated','graduated') NOT NULL,
  note VARCHAR(500) NULL,
  decided_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_target_progression (school_id, student_id, to_session_id),
  KEY idx_progression_history (school_id, student_id, created_at),
  CONSTRAINT fk_progression_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_from_session FOREIGN KEY (from_session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_to_session FOREIGN KEY (to_session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_from_class FOREIGN KEY (from_class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_to_class FOREIGN KEY (to_class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_user FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_progression_student_tenant FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  CONSTRAINT fk_progression_from_session_tenant FOREIGN KEY (from_session_id, school_id) REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_progression_to_session_tenant FOREIGN KEY (to_session_id, school_id) REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_progression_from_class_tenant FOREIGN KEY (from_class_id, school_id) REFERENCES classes(id, school_id),
  CONSTRAINT fk_progression_to_class_tenant FOREIGN KEY (to_class_id, school_id) REFERENCES classes(id, school_id),
  CONSTRAINT fk_progression_user_tenant FOREIGN KEY (decided_by, school_id) REFERENCES users(id, school_id)
) ENGINE=InnoDB;
