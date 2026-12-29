-- 0690 doğrulaması: telefon_degisikligi tablosunda değişiklik izi tetikleyicisi ve Kamuya Açık olamayan bilgi sınıfı vardır.
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'telefon_degisikligi'::regclass AND tgname = 'telefon_degisikligi_iz')
   AND EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'telefon_degisikligi'::regclass AND conname = 'telefon_degisikligi_bilgi_sinifi_kisisel') AS tamam,
  'OND-06: telefon değişikliği tablosunda değişiklik izi ve bilgi sınıfı' AS ad;
