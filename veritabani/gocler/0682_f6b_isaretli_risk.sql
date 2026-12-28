-- F6a-K1 (CEO 28.12.2026, B): önceden işaretlenmiş gizli hasar riskinden doğan ek iş, Teknik Uzmanın "Onay sonrası ilave iş oranı" göstergesinden hariç tutulur.
-- Önceden işaretlenmiş risk: onaylı ana teklif kararından önce Teknik Uzmanın keşif kaydında yazdığı erişilemeyen alan (kesif.erisilemeyen_alanlar) veya
-- onaylı teknik raporda "ek inceleme gerektiren alan" yanıtı (teknik_rapor.ek_inceleme_gerekir, ek_inceleme_alani). Ek keşif paketi (onaylı ana teklifi olan dosyadaki paket)
-- LGM kontrolünde Operasyon Müdürü veya Teknik Müdürce bu risklerden birine bağlanır; bağ değişirse iki onay yenilenir. Bağlı paketten doğan Ek Fiyat Teklifi oranda sayılmaz.
-- Gösterge tanımı Teknik Müdürün gözetim göstergesiyle aynıdır: onaylı Ek Fiyat Teklifi / onaylı ana teklif, zorluk katsayısıyla ağırlıklı. Önceki tanım saklanır; kayıt silinmez.
ALTER TABLE kesif_paketi ADD COLUMN IF NOT EXISTS risk_kesif_ref uuid REFERENCES kesif (kimlik), ADD COLUMN IF NOT EXISTS risk_rapor_ref uuid REFERENCES teknik_rapor (kimlik);
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kesif_paketi_tek_risk') THEN
  ALTER TABLE kesif_paketi ADD CONSTRAINT kesif_paketi_tek_risk CHECK (risk_kesif_ref IS NULL OR risk_rapor_ref IS NULL); END IF; END $$;
CREATE INDEX IF NOT EXISTS kesif_paketi_risk_kesif ON kesif_paketi (risk_kesif_ref); -- DNT-8: ana kayda bağlanan yabancı anahtar indekslidir
CREATE INDEX IF NOT EXISTS kesif_paketi_risk_rapor ON kesif_paketi (risk_rapor_ref);
CREATE INDEX IF NOT EXISTS kesif_paketi_cetvel ON kesif_paketi (cetvel_ref);
COMMENT ON COLUMN kesif_paketi.risk_kesif_ref IS 'F6a-K1 (0682): ek kapsamın doğduğu, ana teklif kararından önce keşif kaydında işaretlenmiş erişilemeyen alan; ilave iş oranından hariç tutma bağı.';
COMMENT ON COLUMN kesif_paketi.risk_rapor_ref IS 'F6a-K1 (0682): ek kapsamın doğduğu, ana teklif kararından önce onaylı teknik raporda işaretlenmiş ek inceleme alanı; ilave iş oranından hariç tutma bağı.';

CREATE TABLE IF NOT EXISTS karne_gocu_0682 (kimlik uuid PRIMARY KEY, hesap text NOT NULL, veri_kaynagi text, olusturma_zamani timestamptz NOT NULL DEFAULT now());
COMMENT ON TABLE karne_gocu_0682 IS 'F6a-K1 (0682): tanımı değişen karne göstergesinin önceki hesap ve veri kaynağı metni; geri dönüş betiği bunları yazar.';
DROP TRIGGER IF EXISTS karne_gocu_0682_iz ON karne_gocu_0682;
CREATE TRIGGER karne_gocu_0682_iz AFTER UPDATE OR DELETE ON karne_gocu_0682 FOR EACH ROW EXECUTE FUNCTION kayit_iz(); -- YG-1109: değişiklik izi
INSERT INTO karne_gocu_0682 (kimlik, hesap, veri_kaynagi) SELECT kimlik, hesap, veri_kaynagi FROM karne_gosterge WHERE rol_adi = 'Teknik Uzman' AND gosterge = 'Onay sonrası ilave iş oranı' ON CONFLICT (kimlik) DO NOTHING;
UPDATE karne_gosterge SET
  hesap = 'Görev aldığı ve dönemde teslim edilen dosyalarda onaylı ana teklif sonrası onaylanan Ek Fiyat Teklifi bedeli / onaylı ana teklif bedeli; keşif kaydında veya teknik raporda önceden işaretlenmiş erişilemeyen alan / gizli hasar riskine bağlanan ek keşif paketinden doğanlar hariç; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)',
  veri_kaynagi = 'Fiyat teklifleri (Ek Fiyat Teklifi), keşif paketi işaretli risk bağı, keşif kaydı, RP-RAP-002'
 WHERE rol_adi = 'Teknik Uzman' AND gosterge = 'Onay sonrası ilave iş oranı';
