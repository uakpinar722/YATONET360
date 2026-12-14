-- 0622 geri dönüş.
ALTER TABLE akademi_ders DROP CONSTRAINT IF EXISTS akademi_ders_sahibi;
DELETE FROM akademi_beyan WHERE ders_ref IN (SELECT kimlik FROM akademi_ders WHERE olusturan_ref IS NULL);
DELETE FROM akademi_ders WHERE olusturan_ref IS NULL;
ALTER TABLE akademi_ders ALTER COLUMN olusturan_ref SET NOT NULL;
ALTER TABLE akademi_ders DROP COLUMN IF EXISTS kod;
