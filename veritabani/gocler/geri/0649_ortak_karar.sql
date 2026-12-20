-- 0649 geri dönüş.
DROP TABLE IF EXISTS ortak_karar;
ALTER TABLE uygunsuzluk DROP COLUMN IF EXISTS ortak_karar_turu;
ALTER TABLE kontrol_noktasi DROP COLUMN IF EXISTS onay_turu;
