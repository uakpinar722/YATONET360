-- SDL-M1 (CEO 31.12.2026, karar 105): firma başvurusunda branş başına ayrı "Branş Yetkinliği Onayı" kartı açılmaz. Branşlar tek "Başvuruyu Karara Bağla"
-- ekranında işaretlenir ve Firma Karar Önerisi kartının tek onayıyla kesinleşir; branş önerisi bu sütunla karar önerisine bağlanır.
ALTER TABLE brans_yetkinlik_onerisi ADD COLUMN IF NOT EXISTS karar_onerisi_ref uuid REFERENCES firma_karar_onerisi (kimlik);
COMMENT ON COLUMN brans_yetkinlik_onerisi.karar_onerisi_ref IS 'SDL-M1 (0706): başvuruda branş önerisinin bağlı olduğu firma karar önerisi; doluysa ayrı onay kartı açılmaz, karar önerisinin onayıyla kesinleşir';
CREATE INDEX IF NOT EXISTS brans_yetkinlik_onerisi_karar ON brans_yetkinlik_onerisi (karar_onerisi_ref) WHERE karar_onerisi_ref IS NOT NULL;
