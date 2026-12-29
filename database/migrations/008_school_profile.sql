-- SCOLIVRA school profile fields. Run once against the SCOLIVRA TiDB database.
ALTER TABLE schools
  ADD COLUMN address VARCHAR(500) NULL,
  ADD COLUMN contact_phone VARCHAR(60) NULL,
  ADD COLUMN logo_url VARCHAR(1000) NULL;
