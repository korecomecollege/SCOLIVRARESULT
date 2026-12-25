-- SCOLIVRA recovery migration for the partially executed 20261225 additive migration.
-- Target database: scolivra_results (TiDB v8.5.3).
-- Run this recovery file AFTER the original migration stopped at student_progression.
-- Safe for indexes already added: CREATE INDEX IF NOT EXISTS avoids duplicate-index errors.
-- Does not drop tables, delete records, or recreate/modify user credentials.

-- 1. Ensure every parent table has the exact composite unique key required
--    by SCOLIVRA's school-tenant foreign keys. Run these BEFORE dependent tables.

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_id_school
  ON users (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sessions_id_school
  ON academic_sessions (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_id_school
  ON classes (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_id_school
  ON subjects (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_students_id_school
  ON students (id, school_id);

-- 2. Create the final missing progression table only after all parent indexes exist.
--    IF NOT EXISTS protects against an already-created table.

CREATE TABLE IF NOT EXISTS student_progression (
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
  CONSTRAINT fk_progression_school FOREIGN KEY (school_id)
    REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_student FOREIGN KEY (student_id)
    REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_from_session FOREIGN KEY (from_session_id)
    REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_to_session FOREIGN KEY (to_session_id)
    REFERENCES academic_sessions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_from_class FOREIGN KEY (from_class_id)
    REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_to_class FOREIGN KEY (to_class_id)
    REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_progression_user FOREIGN KEY (decided_by)
    REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_progression_student_tenant FOREIGN KEY (student_id, school_id)
    REFERENCES students(id, school_id),
  CONSTRAINT fk_progression_from_session_tenant FOREIGN KEY (from_session_id, school_id)
    REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_progression_to_session_tenant FOREIGN KEY (to_session_id, school_id)
    REFERENCES academic_sessions(id, school_id),
  CONSTRAINT fk_progression_from_class_tenant FOREIGN KEY (from_class_id, school_id)
    REFERENCES classes(id, school_id),
  CONSTRAINT fk_progression_to_class_tenant FOREIGN KEY (to_class_id, school_id)
    REFERENCES classes(id, school_id),
  CONSTRAINT fk_progression_user_tenant FOREIGN KEY (decided_by, school_id)
    REFERENCES users(id, school_id)
) ENGINE=InnoDB;

-- 3. Verify the resulting table exists.
SHOW CREATE TABLE student_progression;
