-- YG-1314: dış sistemden gelen webhook olayları imzayla doğrulanır; olay kimliği, oluşma ve teslim zamanı ayrı tutulur. Aynı olayın tekrar
-- gelmesi ikinci iş üretmez (kaynak + olay kimliği tekil); aynı nesne için daha eski tarihli olay sıra dışı sayılır ve uygulanmaz.
CREATE TABLE entegrasyon_olayi (
  kimlik bigserial PRIMARY KEY, kaynak text NOT NULL, olay_kimligi text NOT NULL, olay_turu text NOT NULL, nesne text,
  olusma_zamani timestamptz NOT NULL, teslim_zamani timestamptz NOT NULL DEFAULT now(), tekrar_sayisi integer NOT NULL DEFAULT 0, son_tekrar_zamani timestamptz,
  sonuc text NOT NULL CHECK (sonuc IN ('İşlendi', 'Sıra Dışı', 'İşleyici Yok', 'Hata')), hata text, govde jsonb NOT NULL,
  UNIQUE (kaynak, olay_kimligi)
);
CREATE INDEX entegrasyon_olayi_nesne ON entegrasyon_olayi (kaynak, nesne, olusma_zamani DESC) WHERE sonuc = 'İşlendi';
-- İmzası doğrulanamayan teslimler olay olarak işlenmez; yalnız kanıt olarak kaydedilir.
CREATE TABLE entegrasyon_olayi_reddi (
  kimlik bigserial PRIMARY KEY, kaynak text NOT NULL, neden text NOT NULL, kaynak_adres text, zaman timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON entegrasyon_olayi TO yatonet_uygulama;
GRANT SELECT, INSERT ON entegrasyon_olayi_reddi TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE entegrasyon_olayi_kimlik_seq, entegrasyon_olayi_reddi_kimlik_seq TO yatonet_uygulama;
CREATE TRIGGER entegrasyon_olayi_iz AFTER UPDATE OR DELETE ON entegrasyon_olayi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER entegrasyon_olayi_reddi_iz AFTER UPDATE OR DELETE ON entegrasyon_olayi_reddi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- YG-905, YG-1322: banka ekstresi dosyası içe aktarılır; her alacak hareketi için sistem eşleşecek faturayı önerir, Muhasebe ve Finans Müdürü
-- onaylayınca tahsilat yazılır. Aynı ekstre ikinci kez aktarılmaz (dosya özeti tekil); ay sonunda eşleşmeyen hareketler raporlanır.
CREATE TABLE banka_ekstresi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), banka_hesabi text NOT NULL, para_birimi text NOT NULL CHECK (para_birimi IN ('EUR', 'TRY')),
  dosya_adi text NOT NULL, ozet_sha256 text NOT NULL UNIQUE, ilk_tarih date, son_tarih date, hareket_sayisi integer NOT NULL,
  yukleyen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE banka_hareketi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), ekstre_ref uuid NOT NULL REFERENCES banka_ekstresi (kimlik), sira integer NOT NULL,
  tarih date NOT NULL, tutar numeric(16,2) NOT NULL, aciklama text NOT NULL DEFAULT '', karsi_taraf text, karsi_iban text, referans text,
  eslesme_durumu text NOT NULL DEFAULT 'Eşleşmedi' CHECK (eslesme_durumu IN ('Eşleşmedi', 'Önerildi', 'Onaylandı', 'Reddedildi', 'Kapsam Dışı')),
  onerilen_fatura_ref uuid REFERENCES musteri_faturasi (kimlik), oneri_puani integer, oneri_gerekcesi text,
  karar_veren_ref text REFERENCES kullanici_hesabi (kimlik), karar_zamani timestamptz, karar_notu text, tahsilat_eur numeric(14,2),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT banka_hareketi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(), UNIQUE (ekstre_ref, sira)
);
CREATE INDEX banka_hareketi_durum ON banka_hareketi (eslesme_durumu, tarih);
GRANT SELECT, INSERT ON banka_ekstresi TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE ON banka_hareketi TO yatonet_uygulama;
CREATE TRIGGER banka_ekstresi_iz AFTER UPDATE OR DELETE ON banka_ekstresi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER banka_hareketi_iz AFTER UPDATE OR DELETE ON banka_hareketi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('banka_hareketi', 'Eşleşmedi', 'Banka hareketi için eşleşecek açık fatura bulunamadı.', 'Ekstre aktarılınca öneri çıkmazsa veya öneri reddedilince', 'Muhasebe ve Finans Müdürü faturayı seçip onaylayınca Onaylandı; tahsilat dışı hareketse Kapsam Dışı', 'Muhasebe ve Finans Müdürü', ARRAY['Onaylandı', 'Kapsam Dışı']::text[], false, false, NULL, NULL),
  ('banka_hareketi', 'Önerildi', 'Sistem hareketin eşleşeceği faturayı önerdi; Muhasebe ve Finans Müdürü onayı bekleniyor.', 'Ekstre aktarılınca tutar, fatura veya dosya numarası ve ödeyen adıyla öneri çıkınca', 'Onaylanınca Onaylandı; reddedilince Reddedildi', 'Muhasebe ve Finans Müdürü', ARRAY['Onaylandı', 'Reddedildi', 'Kapsam Dışı']::text[], false, false, NULL, NULL),
  ('banka_hareketi', 'Onaylandı', 'Hareket faturaya eşleşti; tahsilat yazıldı.', 'Muhasebe ve Finans Müdürü eşleşmeyi onaylayınca', 'Son durum; değişmez', 'Muhasebe ve Finans Müdürü', '{}'::text[], false, false, NULL, NULL),
  ('banka_hareketi', 'Reddedildi', 'Sistem önerisi kabul edilmedi; hareket eşleşmeyi bekliyor.', 'Muhasebe ve Finans Müdürü öneriyi gerekçeyle reddedince', 'Başka fatura seçilip onaylanınca Onaylandı; tahsilat dışı hareketse Kapsam Dışı', 'Muhasebe ve Finans Müdürü', ARRAY['Onaylandı', 'Kapsam Dışı']::text[], true, false, NULL, NULL),
  ('banka_hareketi', 'Kapsam Dışı', 'Hareket müşteri tahsilatı değildir (masraf, virman, faiz vb.).', 'Muhasebe ve Finans Müdürü gerekçeyle işaretleyince', 'Son durum; değişmez', 'Muhasebe ve Finans Müdürü', '{}'::text[], true, false, NULL, NULL);
