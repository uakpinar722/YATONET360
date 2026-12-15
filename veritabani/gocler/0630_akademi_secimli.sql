-- CEO 15.12.2026: Akademide zorunlu eğitimlerin yanında işle ilgili geliştirici Seçimli eğitimler.
ALTER TABLE akademi_ders DROP CONSTRAINT IF EXISTS akademi_ders_tur_check;
ALTER TABLE akademi_ders ADD CONSTRAINT akademi_ders_tur_check CHECK (tur IN ('Zorunlu', 'Oryantasyon', 'Rol Müfredatı', 'Saha Oryantasyonu', 'Seçimli'));
