-- 0611 geri dönüş.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'rol_devri';
DROP TRIGGER IF EXISTS rol_atamasi_ikiz_devri ON rol_atamasi;
DROP FUNCTION IF EXISTS rol_ikiz_devri();
DROP TABLE IF EXISTS rol_devri;
DROP TABLE IF EXISTS ikiz_gorev_plani;
ALTER TABLE rol_atamasi DROP COLUMN IF EXISTS bagli_roller;
ALTER TABLE rol_atamasi DROP COLUMN IF EXISTS atama_turu;
