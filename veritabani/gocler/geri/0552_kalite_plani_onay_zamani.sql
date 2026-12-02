-- 0552 geri dönüş
DROP TRIGGER kalite_plani_onay_zamani ON kalite_plani;
DROP FUNCTION kalite_plani_onay_damgala();
ALTER TABLE kalite_plani DROP COLUMN onay_zamani;
