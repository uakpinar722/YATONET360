-- YG-164, YAP-2 (CEO 30.11.2026): onay makamının parasal limiti kullanıcı niteliğidir; kişiye özel limit CEO tarafından gerekçeyle tanımlanır, önceki kayıt geçmişe alınır.
CREATE TABLE onay_yetkisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), rol_ref text NOT NULL REFERENCES rol (kimlik),
  limit_eur numeric(14,2) NOT NULL CHECK (limit_eur > 0), gerekce text NOT NULL CHECK (length(trim(gerekce)) > 0), durum text NOT NULL DEFAULT 'Yürürlükte' CHECK (durum IN ('Yürürlükte', 'Geçmiş')),
  tanimlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(), bitis_zamani timestamptz
);
CREATE UNIQUE INDEX onay_yetkisi_yururlukte ON onay_yetkisi (kullanici_ref, rol_ref) WHERE durum = 'Yürürlükte';
CREATE TRIGGER onay_yetkisi_iz AFTER UPDATE OR DELETE ON onay_yetkisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON onay_yetkisi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('onay_yetkisi', 'Yürürlükte', 'Kayıt onaylanmış ve geçerlilik süresi içinde uygulanıyor.', 'CEO limiti gerekçeyle tanımlayınca', 'Yeni limit tanımlanınca', 'CEO', ARRAY['Geçmiş'], true, false, NULL, NULL),
  ('onay_yetkisi', 'Geçmiş', 'Limit yerine yenisi tanımlandı; kayıt iz için tutulur.', 'Aynı kişi ve makam için yeni limit tanımlanınca', 'Yok', 'CEO', '{}'::text[], false, false, NULL, NULL)
ON CONFLICT DO NOTHING;

-- YG-099: gümrük müşavirine gönderilen görevlendirme talimatı (BLD-109) dosyada kayıtlıdır.
CREATE TABLE gumruk_musaviri_talimati (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), dosya_ref uuid NOT NULL REFERENCES dosya (kimlik), musavir_adi text NOT NULL CHECK (length(trim(musavir_adi)) > 0),
  eposta text NOT NULL CHECK (eposta ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), dil text NOT NULL CHECK (dil IN ('tr', 'en')), metin text NOT NULL, gonderen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT gumruk_musaviri_talimati_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')) -- YG-1177: kişisel veri (müşavir e-postası)
);
CREATE INDEX gumruk_musaviri_talimati_dosya ON gumruk_musaviri_talimati (dosya_ref);
CREATE TRIGGER gumruk_musaviri_talimati_iz AFTER UPDATE OR DELETE ON gumruk_musaviri_talimati FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON gumruk_musaviri_talimati TO yatonet_uygulama;

-- MB-2: kamera ve konum izni aydınlatma metinleri onaylı metin kütüphanesinde "Aydınlatma" türüyle tutulur.
ALTER TABLE sablon_metni DROP CONSTRAINT sablon_metni_tur_check, ADD CONSTRAINT sablon_metni_tur_check CHECK (tur IN ('Matbu', 'Bildirim', 'Onay', 'Aydınlatma'));

-- KS-1 (CEO 30.11.2026): kalite başlangıç puanı kabul sonucuna göre verilir; Koşullu Kabul katalogdaki B değeri (80) olur. Yeni parametre sürümü, eski sürüm kayıtları değişmez.
INSERT INTO karne_parametresi (surum, yururluk_baslangic, deger, gerekce)
SELECT max(surum) + 1, DATE '2026-11-30', (SELECT deger FROM karne_parametresi ORDER BY surum DESC LIMIT 1) || '{"kosullu_kabul": 80}'::jsonb, 'KS-1 (CEO 30.11.2026): puan kabul sonucuna göre; Kabul 100, Koşullu Kabul 80, Ret 0'
FROM karne_parametresi;

-- TN-4 (CEO 30.11.2026): ETBİS kuralı (MUM-031) site ve portal yayınında (üretime alma) uygulanır.
UPDATE uyum_kurali SET olay_kodu = 'yayin' WHERE mum_no = 'MUM-031' AND olay_kodu IS NULL;
