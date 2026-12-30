-- KAN-1 (CEO 30.12.2026): belgenin (fotoğrafın) geldiği kanal listesine "Diğer" eklenir (LST_BELGE_KAYNAK_KANALI). Diğer seçilince kanal adı (ör. Telegram,
-- Kargo ile USB) ayrı sütunda tutulur; kaynak_kanali raporlarda (Sistem / elle yüklenen) ve Üçüncü Taraf işaretinde kullanıldığından serbest metin oraya yazılmaz.
DO $$ DECLARE k text; BEGIN
  FOR k IN SELECT conname FROM pg_constraint WHERE conrelid = 'belge'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%kaynak_kanali%' LOOP
    EXECUTE format('ALTER TABLE belge DROP CONSTRAINT %I', k);
  END LOOP;
END $$;
ALTER TABLE belge ADD COLUMN IF NOT EXISTS kaynak_kanali_diger text;
ALTER TABLE belge ADD CONSTRAINT belge_kaynak_kanali_check CHECK (kaynak_kanali IN ('WhatsApp', 'E-posta', 'Elden', 'Firma Portalı', 'Sistem', 'Diğer'));
ALTER TABLE belge ADD CONSTRAINT belge_kaynak_kanali_diger_check CHECK (kaynak_kanali <> 'Diğer' OR length(btrim(coalesce(kaynak_kanali_diger, ''))) > 0);
COMMENT ON COLUMN belge.kaynak_kanali_diger IS 'KAN-1 (0697): kaynak kanalı Diğer ise kanalın adı';
