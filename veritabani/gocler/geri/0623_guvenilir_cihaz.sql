-- 0623 geri dönüş.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'guvenilir_cihaz';
DROP TABLE IF EXISTS guvenilir_cihaz;
