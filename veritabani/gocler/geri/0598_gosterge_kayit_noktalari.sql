-- 0598 geri dönüş
DROP TABLE ceo_yazisma;
ALTER TABLE odeme_takvimi_kalemi DROP CONSTRAINT odeme_takvimi_kalemi_tur_check, ADD CONSTRAINT odeme_takvimi_kalemi_tur_check CHECK (tur IN ('Vergi', 'SGK', 'Diğer'));
ALTER TABLE ic_denetim_bulgu DROP COLUMN kosul, DROP COLUMN olcut, DROP COLUMN neden, DROP COLUMN etki, DROP COLUMN hedef_tarih;
ALTER TABLE ic_denetim DROP COLUMN rapor_zamani;
ALTER TABLE yayin_seti DROP COLUMN planlanan_tarih;
