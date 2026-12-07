-- 0593 geri dönüş
ALTER TABLE firma_gunluk_kaydi DROP CONSTRAINT firma_gunluk_kaydi_konum, DROP COLUMN konum_enlem, DROP COLUMN konum_boylam;
