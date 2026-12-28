-- SCOLIVRA subject catalogue model.
-- Run once during the final database migration stage, after the application
-- code using the school-wide catalogue has been deployed.
-- Subject eligibility is now selected individually for each student.
-- Teacher assignments remain class/department scoped; they no longer depend
-- on a separate class_subjects offering table.
DROP TABLE IF EXISTS class_subjects;
ALTER TABLE subjects DROP COLUMN is_compulsory;
