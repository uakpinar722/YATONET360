-- 0644 geri dönüş.
ALTER TABLE onay_talebi DROP COLUMN IF EXISTS devreden_kullanici_ref, DROP COLUMN IF EXISTS devreden_telefon;
