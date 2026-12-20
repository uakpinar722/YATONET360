-- EKS-8 (CEO 19.12.2026, KLT-1): A sınıfı serbest bırakma ile Kritik ve Emniyet işaretli uygunsuzluk kararı Teknik Müdür ile Hukuk, Risk ve Uyum Direktörünün ortak kararıdır;
-- anlaşamazlarsa karar Genel Müdür Yardımcısına (görev ayrılığında CEO) çıkar. Her makamın kararı (Onayladı, Reddetti, İade Etti), rolü ve zamanı ayrı satırda tutulur.
-- Kayıt eklenir, değiştirilmez ve silinmez; tur_no her yeni onaya sunuşta bir artar (iade edilip yeniden gönderilen kayıt yeni turdur).
CREATE TABLE ortak_karar (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  konu text NOT NULL CHECK (konu IN ('A Sınıfı Serbest Bırakma', 'Kritik Uygunsuzluk Kararı')),
  nesne_ref uuid NOT NULL,
  tur_no int NOT NULL CHECK (tur_no >= 1),
  makam text NOT NULL CHECK (makam IN ('Teknik Müdür', 'Hukuk, Risk ve Uyum Direktörü', 'Genel Müdür Yardımcısı', 'CEO')),
  karar text NOT NULL CHECK (karar IN ('Onayladı', 'Reddetti', 'İade Etti')),
  onerilen text,
  gerekce text,
  yapan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  vekaleten boolean NOT NULL DEFAULT false,
  zaman timestamptz NOT NULL DEFAULT now(),
  UNIQUE (konu, nesne_ref, tur_no, makam),
  CHECK (karar = 'Onayladı' OR length(trim(coalesce(gerekce, ''))) > 0)
);
CREATE INDEX ortak_karar_nesne ON ortak_karar (nesne_ref, tur_no);
GRANT SELECT, INSERT ON ortak_karar TO yatonet_uygulama;
CREATE TRIGGER ortak_karar_iz AFTER UPDATE OR DELETE ON ortak_karar FOR EACH ROW EXECUTE FUNCTION kayit_iz();
ALTER TABLE kontrol_noktasi ADD COLUMN onay_turu int NOT NULL DEFAULT 0;
ALTER TABLE uygunsuzluk ADD COLUMN ortak_karar_turu int NOT NULL DEFAULT 0;
-- Onayda bekleyen A sınıfı noktalar 1. turdadır; bu turda verilmiş Serbest Bırak kararları denetim izinden rol ve zamanıyla aktarılır.
UPDATE kontrol_noktasi SET onay_turu = 1 WHERE onaya_gonderme_zamani IS NOT NULL AND serbest_birakma_zamani IS NULL;
INSERT INTO ortak_karar (konu, nesne_ref, tur_no, makam, karar, yapan_ref, zaman)
SELECT DISTINCT ON (n.kimlik, d.yeni_deger->>'makam') 'A Sınıfı Serbest Bırakma', n.kimlik, 1, d.yeni_deger->>'makam', 'Onayladı', d.aktor_ref, d.olay_zamani
FROM kontrol_noktasi n JOIN denetim_izi d ON d.nesne_kimligi = n.kimlik::text AND d.eylem = 'A Sınıfı Serbest Bırak' AND d.olay_zamani >= n.onaya_gonderme_zamani
WHERE n.onay_turu = 1 AND n.serbest_birakma_zamani IS NULL AND d.aktor_ref IS NOT NULL AND d.yeni_deger->>'makam' IN ('Teknik Müdür', 'Hukuk, Risk ve Uyum Direktörü')
ORDER BY n.kimlik, d.yeni_deger->>'makam', d.olay_zamani;
