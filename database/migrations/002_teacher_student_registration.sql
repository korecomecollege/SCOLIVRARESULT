-- SCOLIVRA teacher username login and student subject registration migration.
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

-- The three senior secondary levels are available as separate class choices.
INSERT INTO classes (school_id, name)
SELECT s.id, c.name
FROM schools s
CROSS JOIN (
  SELECT 'SS1' AS name UNION ALL SELECT 'SS2' UNION ALL SELECT 'SS3'
) c
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- Set the requested compulsory/optional subject defaults for every school.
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
ON DUPLICATE KEY UPDATE active=TRUE, is_compulsory=VALUES(is_compulsory);

UPDATE subjects
SET is_compulsory = CASE
  WHEN name IN ('Biology','Civic','Data Processing','Economics','English 1','English 3','Mathematics') THEN TRUE
  ELSE FALSE
END
WHERE name IN ('Agricultural Science','Biology','Chemistry','Civic','Data Processing','Economics','English 1','English 3','Further Mathematics','Geography','Livestock','Marketing','Mathematics','Physics');

-- Preserve existing students' previously assigned class subjects and any subjects
-- already represented by result records during the transition.
INSERT IGNORE INTO student_subjects (school_id, student_id, subject_id)
SELECT st.school_id, st.id, ta.subject_id
FROM students st
JOIN teacher_assignments ta
  ON ta.school_id=st.school_id AND ta.class_id=st.class_id;

INSERT IGNORE INTO student_subjects (school_id, student_id, subject_id)
SELECT r.school_id, r.student_id, r.subject_id
FROM results r;
