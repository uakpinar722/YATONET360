-- YMM-K2 A (CEO 24.12.2026): yat marka ve model kataloğunda kaynakla doğrulanmayan satırlar seçim listesinden çıkar; silinmez.
-- dogrulama: 'Doğrulandı' (kaynakla teyitli, /yat/marka ve /yat/model listesinde görünür), 'Doğrulanmadı' (varsayılan; listede görünmez),
-- 'Bulunamadı' (kaynakta bulunamadı; listede görünmez). kaynak_url: doğrulamanın dayandığı kaynak.
-- Değerler veri/yat_marka_model_dogrulama.tsv dosyasından kurulumda (araclar/kurulum.ts) eşitlenir. Mevcut yatların marka_model_ref bağı değişmez.
ALTER TABLE yat_marka_model ADD COLUMN IF NOT EXISTS dogrulama text NOT NULL DEFAULT 'Doğrulanmadı',
  ADD COLUMN IF NOT EXISTS kaynak_url text;
ALTER TABLE yat_marka_model DROP CONSTRAINT IF EXISTS yat_marka_model_dogrulama_check;
ALTER TABLE yat_marka_model ADD CONSTRAINT yat_marka_model_dogrulama_check CHECK (dogrulama IN ('Doğrulandı', 'Doğrulanmadı', 'Bulunamadı'));
CREATE INDEX IF NOT EXISTS yat_marka_model_dogrulanan ON yat_marka_model (lower(marka)) WHERE dogrulama = 'Doğrulandı';

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN yat_marka_model.dogrulama IS 'YMM-K2 (0664): kaynakla doğrulama durumu; seçim listesinde yalnız Doğrulandı görünür.';
