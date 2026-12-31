USE scolivra_results;

-- SCOLIVRA live TiDB migration 003
-- Target: existing scolivra_results database whose live schema was inspected before preparation.
-- This is a ONE-TIME migration. Do not run migration 002.
-- It preserves the existing platform_owner and school_admin accounts.
-- It does not create a school, change school approval, or create an academic session.
-- After this migration, the school administrator can create/activate the academic session.
--
-- Expected pre-migration state verified:
-- schools=1; classes=0; students=0; subjects=0; teacher_assignments=0;
-- class_subject_settings=0; results=0; academic_sessions=0.
--
-- IMPORTANT FOR TiDB CLOUD SQL EDITOR ON WINDOWS:
-- Ctrl+Enter / Run executes only the current statement (or selected text).
-- To execute this complete migration from top to bottom, use Shift+Ctrl+Enter
-- with no text selected. Confirm the query log shows each statement running.
-- Do NOT execute only the final verification SELECT; it expects both new tables.
-- Run statements in order. TiDB DDL auto-commits; if a statement fails, STOP and
-- report the exact error rather than rerunning the whole file.

-- 1. Add teacher profile and username-login fields.
-- Existing email addresses remain unchanged; only the column becomes nullable
-- so newly created teacher accounts can use username instead of email.
ALTER TABLE users
  MODIFY COLUMN email VARCHAR(190) NULL,
  ADD COLUMN surname VARCHAR(100) NULL AFTER full_name,
  ADD COLUMN first_name VARCHAR(100) NULL AFTER surname,
  ADD COLUMN staff_number VARCHAR(40) NULL AFTER first_name,
  ADD COLUMN username VARCHAR(80) NULL AFTER staff_number,
  ADD UNIQUE KEY uq_user_username (username),
  ADD UNIQUE KEY uq_teacher_staff_number (school_id, staff_number);

-- 2. Subject catalogue metadata used by school registration.
ALTER TABLE subjects
  ADD COLUMN is_compulsory TINYINT(1) NOT NULL DEFAULT 0 AFTER active;

-- 3. Student profile additions and school-scoped admission-session relationship.
ALTER TABLE students
  ADD COLUMN gender ENUM('Male','Female') NULL AFTER other_names,
  ADD COLUMN department ENUM('Science','Arts','Commercial') NULL AFTER gender,
  ADD COLUMN admission_session_id BIGINT UNSIGNED NULL AFTER department,
  ADD KEY idx_students_session_tenant (admission_session_id, school_id),
  ADD CONSTRAINT fk_students_admission_session_tenant
    FOREIGN KEY (admission_session_id, school_id)
    REFERENCES academic_sessions (id, school_id)
    ON DELETE RESTRICT;

-- 4. Make teacher assignments explicitly class/department scoped.
-- There are currently zero assignment rows, so no legacy assignment conversion is required.
ALTER TABLE teacher_assignments
  DROP INDEX uq_teacher_assignment,
  ADD COLUMN department_scope VARCHAR(20) NOT NULL DEFAULT '' AFTER class_id,
  ADD UNIQUE KEY uq_teacher_assignment_scope
    (school_id, teacher_id, class_id, department_scope, subject_id);

-- 5. Canonical class/department subject offerings.
-- Empty department_scope is used only for JSS1-JSS3.
-- Senior classes use exactly Science, Arts, or Commercial.
CREATE TABLE class_subjects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  school_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  department_scope VARCHAR(20) NOT NULL DEFAULT '',
  subject_id BIGINT UNSIGNED NOT NULL,
  is_compulsory TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_class_subject_scope
    (school_id, class_id, department_scope, subject_id),
  KEY idx_class_subject_class_tenant (class_id, school_id),
  KEY idx_class_subject_subject_tenant (subject_id, school_id),
  CONSTRAINT fk_class_subject_school
    FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE RESTRICT,
  CONSTRAINT fk_class_subject_class_tenant
    FOREIGN KEY (class_id, school_id) REFERENCES classes (id, school_id) ON DELETE RESTRICT,
  CONSTRAINT fk_class_subject_subject_tenant
    FOREIGN KEY (subject_id, school_id) REFERENCES subjects (id, school_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Student subject registrations.
CREATE TABLE student_subjects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_student_subject (school_id, student_id, subject_id),
  KEY idx_student_subject_student_tenant (student_id, school_id),
  KEY idx_student_subject_subject_tenant (subject_id, school_id),
  CONSTRAINT fk_student_subject_school
    FOREIGN KEY (school_id) REFERENCES schools (id) ON DELETE RESTRICT,
  CONSTRAINT fk_student_subject_student_tenant
    FOREIGN KEY (student_id, school_id) REFERENCES students (id, school_id) ON DELETE RESTRICT,
  CONSTRAINT fk_student_subject_subject_tenant
    FOREIGN KEY (subject_id, school_id) REFERENCES subjects (id, school_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Seed the six class levels for every existing school.
INSERT INTO classes (school_id, name)
SELECT s.id, c.name
FROM schools s
CROSS JOIN (
  SELECT 'JSS1' AS name UNION ALL
  SELECT 'JSS2' UNION ALL
  SELECT 'JSS3' UNION ALL
  SELECT 'SS1' UNION ALL
  SELECT 'SS2' UNION ALL
  SELECT 'SS3'
) AS c
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 8. Seed the school's subject catalogue.
-- These are catalogue entries only; they are NOT automatically allocated to
-- every class or department. The administrator registers each offering separately.
INSERT INTO subjects (school_id, name, active, is_compulsory)
SELECT s.id, x.name, 1, x.is_compulsory
FROM schools s
CROSS JOIN (
  SELECT 'Agricultural Science' AS name, 0 AS is_compulsory UNION ALL
  SELECT 'Biology', 1 UNION ALL
  SELECT 'Chemistry', 0 UNION ALL
  SELECT 'Civic', 1 UNION ALL
  SELECT 'Data Processing', 1 UNION ALL
  SELECT 'Economics', 1 UNION ALL
  SELECT 'English 1', 1 UNION ALL
  SELECT 'English 3', 1 UNION ALL
  SELECT 'Further Mathematics', 0 UNION ALL
  SELECT 'Geography', 0 UNION ALL
  SELECT 'Livestock', 0 UNION ALL
  SELECT 'Marketing', 0 UNION ALL
  SELECT 'Mathematics', 1 UNION ALL
  SELECT 'Physics', 0
) AS x
ON DUPLICATE KEY UPDATE
  active = VALUES(active),
  is_compulsory = VALUES(is_compulsory);

-- 9. Verification queries. Expected for the one existing school:
-- classes=6, subjects=14, class_subjects=0, student_subjects=0,
-- teacher_assignments=0, students=0, academic_sessions=0.
SELECT 'schools' AS item, COUNT(*) AS total FROM schools
UNION ALL SELECT 'classes', COUNT(*) FROM classes
UNION ALL SELECT 'students', COUNT(*) FROM students
UNION ALL SELECT 'subjects', COUNT(*) FROM subjects
UNION ALL SELECT 'teacher_assignments', COUNT(*) FROM teacher_assignments
UNION ALL SELECT 'class_subjects', COUNT(*) FROM class_subjects
UNION ALL SELECT 'student_subjects', COUNT(*) FROM student_subjects
UNION ALL SELECT 'academic_sessions', COUNT(*) FROM academic_sessions;
