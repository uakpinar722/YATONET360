-- 0682 geri dönüş: Teknik Uzman göstergesinin önceki tanımı yazılır; saklama tablosu, işaretli risk bağı sütunları ve indeksleri kaldırılır (paket kaydı silinmez).
UPDATE karne_gosterge g SET hesap = s.hesap, veri_kaynagi = s.veri_kaynagi FROM karne_gocu_0682 s WHERE s.kimlik = g.kimlik;
DROP TABLE IF EXISTS karne_gocu_0682;
DROP INDEX IF EXISTS kesif_paketi_cetvel;
ALTER TABLE kesif_paketi DROP CONSTRAINT IF EXISTS kesif_paketi_tek_risk, DROP COLUMN IF EXISTS risk_kesif_ref, DROP COLUMN IF EXISTS risk_rapor_ref;
