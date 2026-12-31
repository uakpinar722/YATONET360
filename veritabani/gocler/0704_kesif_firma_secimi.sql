-- SDL-K10 (CEO 31.12.2026): keşif firmasını Operasyon Müdürü dosya açılışında (Dosya Ekibini Ata formu) isteğe bağlı seçer. Dosya ekibi tamamlanınca program bu firmaya
-- keşif iş emrini (mali limit 0, onaysız) dosyanın Teknik Müdürü adına kendiliğinden yayımlar; Teknik Müdüre bilgi gider ve firma kabul etmeden firmayı değiştirebilir.
-- Firma seçilmezse bugünkü yol (Teknik Müdürün "Keşif Talebi Hazır" görevi) sürer.
ALTER TABLE dosya ADD COLUMN IF NOT EXISTS kesif_firma_ref uuid REFERENCES kurulus(kimlik);
COMMENT ON COLUMN dosya.kesif_firma_ref IS 'SDL-K10 (0704): Operasyon Müdürünün dosya açılışında seçtiği keşif firması (isteğe bağlı)';
