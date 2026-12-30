-- School-specific visual identity for administrator, teacher, student workspaces and PIN cards.
-- Run once against the dedicated SCOLIVRA database.
ALTER TABLE schools
  ADD COLUMN brand_primary CHAR(7) NOT NULL DEFAULT '#173B70',
  ADD COLUMN brand_secondary CHAR(7) NOT NULL DEFAULT '#2457A6',
  ADD COLUMN brand_accent CHAR(7) NOT NULL DEFAULT '#D6A743',
  ADD COLUMN brand_background CHAR(7) NOT NULL DEFAULT '#F3F6FB';
