-- 0643 geri dönüş.
ALTER TABLE onay_talebi DROP COLUMN IF EXISTS kod_kanali;
ALTER TABLE kayit_kodu DROP COLUMN IF EXISTS toplam_hatali, DROP COLUMN IF EXISTS son_hata;
