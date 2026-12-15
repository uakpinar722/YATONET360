-- 0630 geri dönüş
UPDATE egitim_plani SET ders_ref = NULL WHERE ders_ref IN (SELECT kimlik FROM akademi_ders WHERE tur = 'Seçimli');
DELETE FROM akademi_beyan WHERE ders_ref IN (SELECT kimlik FROM akademi_ders WHERE tur = 'Seçimli');
DELETE FROM akademi_ders WHERE tur = 'Seçimli';
ALTER TABLE akademi_ders DROP CONSTRAINT IF EXISTS akademi_ders_tur_check;
ALTER TABLE akademi_ders ADD CONSTRAINT akademi_ders_tur_check CHECK (tur IN ('Zorunlu', 'Oryantasyon', 'Rol Müfredatı', 'Saha Oryantasyonu'));
