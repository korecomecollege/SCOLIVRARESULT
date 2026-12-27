-- DEPRECATED: DO NOT EXECUTE THIS MIGRATION AGAINST THE LIVE TiDB SCOLIVRA DATABASE.
-- The live database uses a different existing schema. Use 003_live_tidb_teacher_student_registration.sql instead.
-- This file is retained for historical reference only.

-- SCOLIVRA teacher username login, class/department subject allocation and student registration migration.
-- Run once against the existing SCOLIVRA database. Do not run against Korecome.
ALTER TABLE users
  MODIFY email VARCHAR(190) NULL,
  ADD COLUMN surname VARCHAR(100) NULL AFTER full_name,
  ADD COLUMN first_name VARCHAR(100) NULL AFTER surname,
  ADD COLUMN staff_number VARCHAR(40) NULL AFTER first_name,
  ADD COLUMN username VARCHAR(80) NULL AFTER staff_number,
  ADD UNIQUE KEY uq_user_username (username),
  ADD UNIQUE KEY uq_teacher_staff_number (school_id, staff_number);

-- Give existing teacher accounts a unique username while preserving their old email login.
UPDATE users
SET
  surname = COALESCE(surname, SUBSTRING_INDEX(full_name, ' ', -1)),
  first_name = COALESCE(first_name, SUBSTRING_INDEX(full_name, ' ', 1)),
  staff_number = COALESCE(staff_number, CONCAT('LEGACY-', id)),
  username = COALESCE(username, CONCAT('teacher', id))
WHERE role='teacher';

ALTER TABLE subjects
  ADD COLUMN is_compulsory BOOLEAN NOT NULL DEFAULT FALSE AFTER active;

ALTER TABLE students
  ADD COLUMN gender ENUM('Male','Female') NULL AFTER other_names,
  ADD COLUMN department ENUM('Science','Arts','Commercial') NULL AFTER gender,
  ADD COLUMN admission_session_id BIGINT UNSIGNED NULL AFTER department,
  ADD KEY idx_student_admission_session (school_id, admission_session_id),
  ADD CONSTRAINT fk_students_admission_session FOREIGN KEY (admission_session_id) REFERENCES academic_sessions(id) ON DELETE RESTRICT;

ALTER TABLE teacher_assignments DROP INDEX uq_teacher_assignment, ADD COLUMN department_scope VARCHAR(20) NOT NULL DEFAULT '' AFTER class_id, ADD UNIQUE KEY uq_teacher_assignment_scope (school_id,teacher_id,class_id,department_scope,subject_id);

CREATE TABLE class_subjects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  department_scope VARCHAR(20) NOT NULL DEFAULT '',
  subject_id BIGINT UNSIGNED NOT NULL,
  is_compulsory BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY uq_class_subject_scope (school_id, class_id, department_scope, subject_id),
  KEY idx_class_subject_scope (school_id, class_id, department_scope),
  CONSTRAINT fk_class_subject_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_class_subject_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_class_subject_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Convert existing senior-school teacher assignments into the departments represented by their students.
INSERT IGNORE INTO teacher_assignments (school_id,teacher_id,class_id,department_scope,subject_id)
SELECT DISTINCT ta.school_id,ta.teacher_id,ta.class_id,st.department,ta.subject_id
FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id
JOIN students st ON st.school_id=ta.school_id AND st.class_id=ta.class_id
WHERE cl.name LIKE 'SS%' AND st.department IN ('Science','Arts','Commercial') AND ta.department_scope='';
-- Remove the legacy unscoped senior assignment only when every student in that class has a valid department.
-- If any student is still unclassified, preserve the legacy row for administrative review.
DELETE ta FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id
WHERE cl.name LIKE 'SS%' AND ta.department_scope=''
AND EXISTS (SELECT 1 FROM students st WHERE st.school_id=ta.school_id AND st.class_id=ta.class_id)
AND NOT EXISTS (SELECT 1 FROM students st WHERE st.school_id=ta.school_id AND st.class_id=ta.class_id AND (st.department IS NULL OR st.department NOT IN ('Science','Arts','Commercial')));

CREATE TABLE student_subjects (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_subject (school_id, student_id, subject_id),
  CONSTRAINT fk_student_subject_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT fk_student_subject_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  CONSTRAINT fk_student_subject_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- All junior and senior secondary levels are available as separate class choices.
INSERT INTO classes (school_id, name)
SELECT s.id, c.name
FROM schools s
CROSS JOIN (
  SELECT 'JSS1' AS name UNION ALL SELECT 'JSS2' UNION ALL SELECT 'JSS3' UNION ALL SELECT 'SS1' UNION ALL SELECT 'SS2' UNION ALL SELECT 'SS3'
) c
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- Seed a reusable school subject catalogue. Subjects are not allocated to a class or department until the administrator registers them under that exact scope.
INSERT INTO subjects (school_id, name, active, is_compulsory)
SELECT s.id, x.name, TRUE, x.is_compulsory
FROM schools s
CROSS JOIN (
  SELECT 'Agricultural Science' AS name, FALSE AS is_compulsory UNION ALL
  SELECT 'Biology', TRUE UNION ALL
  SELECT 'Chemistry', FALSE UNION ALL
  SELECT 'Civic', TRUE UNION ALL
  SELECT 'Data Processing', TRUE UNION ALL
  SELECT 'Economics', TRUE UNION ALL
  SELECT 'English 1', TRUE UNION ALL
  SELECT 'English 3', TRUE UNION ALL
  SELECT 'Further Mathematics', FALSE UNION ALL
  SELECT 'Geography', FALSE UNION ALL
  SELECT 'Livestock', FALSE UNION ALL
  SELECT 'Marketing', FALSE UNION ALL
  SELECT 'Mathematics', TRUE UNION ALL
  SELECT 'Physics', FALSE
) x
ON DUPLICATE KEY UPDATE active=TRUE;

-- Preserve historical student-subject links. Existing teacher assignments remain available; new assignments must be registered under an explicit class/department scope.
INSERT IGNORE INTO class_subjects (school_id,class_id,department_scope,subject_id,is_compulsory)
SELECT DISTINCT st.school_id,st.class_id,COALESCE(st.department,''),ta.subject_id,FALSE
FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id
JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END
WHERE st.department IS NOT NULL OR cl.name LIKE 'JSS%';
INSERT IGNORE INTO student_subjects (school_id, student_id, subject_id)
SELECT st.school_id, st.id, ta.subject_id
FROM students st
JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id
JOIN teacher_assignments ta
  ON ta.school_id=st.school_id AND ta.class_id=st.class_id
 AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END;

INSERT IGNORE INTO student_subjects (school_id, student_id, subject_id)
SELECT r.school_id, r.student_id, r.subject_id
FROM results r;
