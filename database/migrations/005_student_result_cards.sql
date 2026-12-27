-- SCOLIVRA student result-card access. Run once against the SCOLIVRA database.
-- Each card grants access to one student's results for one session and term.
CREATE TABLE student_result_cards (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  term ENUM('first','second','third') NOT NULL,
  pin_hash VARCHAR(255) NOT NULL,
  status ENUM('active','revoked') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NULL,
  last_used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_result_card (school_id,student_id,session_id,term),
  KEY idx_student_card_lookup (school_id,student_id,status),
  CONSTRAINT fk_src_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_src_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_src_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_src_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;
