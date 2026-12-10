-- 0606 geri dönüş.
ALTER TABLE mobil_surum DROP CONSTRAINT IF EXISTS mobil_surum_magaza_https;
ALTER TABLE toplanti DROP CONSTRAINT IF EXISTS toplanti_gorusme_baglantisi_https;
DROP INDEX IF EXISTS denetim_izi_sms_istegi_adres;
DROP INDEX IF EXISTS denetim_izi_sms_istegi_nesne;
ALTER TABLE onay_talebi DROP COLUMN IF EXISTS toplam_hatali_deneme;
