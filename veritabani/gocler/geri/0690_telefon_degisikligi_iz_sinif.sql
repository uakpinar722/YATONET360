-- 0690 geri dönüş: değişiklik izi tetikleyicisi ve bilgi sınıfı kaldırılır (tablo ve talepler kalır; tablo 0689 ile kaldırılır).
DROP TRIGGER IF EXISTS telefon_degisikligi_iz ON telefon_degisikligi;
ALTER TABLE telefon_degisikligi DROP CONSTRAINT IF EXISTS telefon_degisikligi_bilgi_sinifi_kisisel;
ALTER TABLE telefon_degisikligi DROP COLUMN IF EXISTS bilgi_sinifi;
