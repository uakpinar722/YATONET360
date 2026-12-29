-- 0689 düzeltmesi (CI, 29.12.2026): telefon_degisikligi tablosu kişisel veri (telefon) taşır. Diğer tablolardaki standart yolla değişiklik izi tetikleyicisi
-- (kayit_iz; telefon alanı kayit_iz_gizli ile maskelenir, 0051/0513) ve bilgi sınıfı (Gizli; Kamuya Açık olamaz, 0386 kuralı) eklenir. 0689 değiştirilmez.
ALTER TABLE telefon_degisikligi ADD COLUMN IF NOT EXISTS bilgi_sinifi text NOT NULL DEFAULT 'Gizli';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'telefon_degisikligi'::regclass AND conname = 'telefon_degisikligi_bilgi_sinifi_kisisel') THEN
    ALTER TABLE telefon_degisikligi ADD CONSTRAINT telefon_degisikligi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'telefon_degisikligi'::regclass AND tgname = 'telefon_degisikligi_iz') THEN
    CREATE TRIGGER telefon_degisikligi_iz AFTER UPDATE OR DELETE ON telefon_degisikligi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
  END IF;
END $$;
COMMENT ON COLUMN telefon_degisikligi.bilgi_sinifi IS 'YG1177-SINIF: kişisel veri (telefon); Kamuya Açık olamaz';
