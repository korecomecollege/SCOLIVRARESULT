-- SCOLIVRA configurable grading bands and principal comment rules.
-- Run once against the SCOLIVRA TiDB database.
-- Rules are school-scoped and independently configurable.
CREATE TABLE school_result_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  school_id BIGINT UNSIGNED NOT NULL,
  rule_type ENUM('grade','principal_comment') NOT NULL,
  min_score DECIMAL(5,2) NOT NULL,
  max_score DECIMAL(5,2) NOT NULL,
  grade_label VARCHAR(20) NULL,
  grade_remark VARCHAR(120) NULL,
  principal_comment VARCHAR(255) NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_school_result_rule (school_id, rule_type, min_score, max_score),
  KEY idx_school_result_rules_active (school_id, rule_type, active, min_score),
  CONSTRAINT fk_srr_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
  CONSTRAINT chk_srr_score_range CHECK (min_score >= 0 AND max_score <= 100 AND min_score <= max_score),
  CONSTRAINT chk_srr_rule_payload CHECK (
    (rule_type='grade' AND grade_label IS NOT NULL AND principal_comment IS NULL)
    OR
    (rule_type='principal_comment' AND principal_comment IS NOT NULL AND grade_label IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
