-- 0631 geri dönüş
DROP INDEX IF EXISTS kurulus_kayit_rolleri;
ALTER TABLE kurulus DROP COLUMN kayit_rolleri, DROP COLUMN ek_kayit_rolleri;
