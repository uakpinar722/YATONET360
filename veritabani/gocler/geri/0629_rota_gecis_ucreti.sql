-- 0629 geri dönüş
ALTER TABLE ozel_arac_onayi DROP COLUMN mesafe_km, DROP COLUMN gecis_tl;
ALTER TABLE seyahat_talebi DROP COLUMN gecis_tl;
DROP TABLE gecis_ucreti;
