-- 0709 geri dönüş: kendiliğinden onay eşiği ve tahmini tutar sütunu kaldırılır (program varsayılan eşikle çalışır; tahmini tutar yazılamaz).
DELETE FROM sistem_parametresi WHERE kod = 'idari_talep_otomatik_onay_esik_eur';
ALTER TABLE idari_talep DROP COLUMN IF EXISTS tahmini_tutar_eur;
