-- YG-1301, YG-1302: API sürüm takvimi (yayım, kapanış tarihi, kullanan sistemin hazırlık süresi). YG-1303: entegrasyon hizmet hesabı anahtarları
-- yalnız özetle saklanır, süreli ve izinlidir; süresi izlenir, iptal edilebilir.
CREATE TABLE api_surumu (
  surum integer PRIMARY KEY CHECK (surum > 0), yayim_tarihi date NOT NULL, kapanis_tarihi date, hazirlik_suresi_gun integer NOT NULL DEFAULT 90 CHECK (hazirlik_suresi_gun > 0),
  aciklama text NOT NULL, kaydeden_ref text REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(), CHECK (kapanis_tarihi IS NULL OR kapanis_tarihi > yayim_tarihi)
);
CREATE TRIGGER api_surumu_iz AFTER UPDATE OR DELETE ON api_surumu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
INSERT INTO api_surumu (surum, yayim_tarihi, aciklama) VALUES (1, current_date, 'İlk sürüm: /api ve /api/v1 aynı sürümü sunar.') ON CONFLICT DO NOTHING;
CREATE TABLE entegrasyon_anahtari (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), ad text NOT NULL CHECK (length(trim(ad)) > 0), hizmet_hesabi text NOT NULL CHECK (length(trim(hizmet_hesabi)) > 0), onek text NOT NULL,
  anahtar_ozeti text NOT NULL UNIQUE, izinler text[] NOT NULL DEFAULT '{}', son_gecerlilik date NOT NULL,
  durum text NOT NULL DEFAULT 'Aktif' CHECK (durum IN ('Aktif', 'İptal', 'Süresi Doldu')), olusturan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(),
  son_kullanim timestamptz, iptal_eden_ref text REFERENCES kullanici_hesabi (kimlik), iptal_zamani timestamptz
);
CREATE TRIGGER entegrasyon_anahtari_iz AFTER UPDATE OR DELETE ON entegrasyon_anahtari FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON api_surumu, entegrasyon_anahtari TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('entegrasyon_anahtari', 'Aktif', 'Kayıt yürürlükte ve kullanılıyor.', 'Bilgi İşlem Müdürü anahtarı üretince', 'İptal veya süre sonu', 'Bilgi İşlem Müdürü', ARRAY['İptal', 'Süresi Doldu'], false, false, NULL, NULL),
  ('entegrasyon_anahtari', 'İptal', 'Kayıt sonuçlanmadan geçersiz kılındı; sonuç doğurmaz.', 'Bilgi İşlem Müdürü veya güvenlik tedbiriyle iptal edilince', 'Yok', 'Bilgi İşlem Müdürü', '{}'::text[], true, false, NULL, NULL),
  ('entegrasyon_anahtari', 'Süresi Doldu', 'Kaydın geçerlilik süresi bitti; yenilenmeden kullanılamaz.', 'Son geçerlilik tarihi geçince', 'Yok', 'Sistem', '{}'::text[], false, false, 'Bilgi İşlem Müdürüne görev', NULL)
ON CONFLICT DO NOTHING;
