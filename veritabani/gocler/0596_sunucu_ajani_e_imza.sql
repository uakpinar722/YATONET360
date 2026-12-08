-- YG-1190: onaylı acil erişimin sunucuda açılıp kapandığı ajan tarafından kayda yazılır.
ALTER TABLE kir_cam_erisim ADD COLUMN sunucu_sonucu text CHECK (sunucu_sonucu IN ('Açıldı', 'Kapatıldı', 'Hata')), ADD COLUMN sunucu_zamani timestamptz, ADD COLUMN sunucu_notu text;
-- YG-1277: onaylı yedek işlemi yedek hesabıyla çalışan ajan tarafından uygulanır.
ALTER TABLE yedek_islem_talebi ADD COLUMN uygulama_sonucu text CHECK (uygulama_sonucu IN ('Uygulandı', 'Hata')), ADD COLUMN uygulama_zamani timestamptz, ADD COLUMN uygulama_notu text;
-- YG-1273: kurtarma tatbikatını sunucu ajanı da kaydedebilir (kaydeden kişi yoksa ajan anahtarı).
ALTER TABLE geri_yukleme_testi ALTER COLUMN kaydeden_ref DROP NOT NULL, ADD COLUMN ajan_ref uuid REFERENCES entegrasyon_anahtari (kimlik),
  ADD CONSTRAINT geri_yukleme_testi_kaydeden CHECK (kaydeden_ref IS NOT NULL OR ajan_ref IS NOT NULL);
-- YG-1042, YG-1197: sunucunun işletim sistemi hesapları ve yetkileri (günlük bildirim) ve onay kayıtlarıyla karşılaştırma sonucu.
CREATE TABLE guvenlik_sunucu_envanteri (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sunucu text NOT NULL,
  veri jsonb NOT NULL,
  aykirilik text[] NOT NULL DEFAULT '{}',
  zaman timestamptz NOT NULL DEFAULT now()
);
-- YG-1334, YG-1335: e-imza talepleri ve doğrulamaları.
CREATE TABLE belge_imza_talebi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  belge_ref uuid NOT NULL REFERENCES belge (kimlik),
  isteyen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  durum text NOT NULL DEFAULT 'Bekliyor' CHECK (durum IN ('Bekliyor', 'İmzalandı', 'Reddedildi')),
  imzali_belge_ref uuid REFERENCES belge (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  sonuc_zamani timestamptz
);
CREATE UNIQUE INDEX belge_imza_talebi_bekleyen ON belge_imza_talebi (belge_ref) WHERE durum = 'Bekliyor';
CREATE TABLE belge_imza_dogrulama (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  belge_ref uuid NOT NULL REFERENCES belge (kimlik),
  sonuc text NOT NULL CHECK (sonuc IN ('Geçerli', 'Geçersiz', 'Doğrulanamadı')),
  imzaci text,
  imza_zamani timestamptz,
  ayrinti text,
  isteyen_ref text REFERENCES kullanici_hesabi (kimlik),
  zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER guvenlik_sunucu_envanteri_iz AFTER UPDATE OR DELETE ON guvenlik_sunucu_envanteri FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER belge_imza_talebi_iz AFTER UPDATE OR DELETE ON belge_imza_talebi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER belge_imza_dogrulama_iz AFTER UPDATE OR DELETE ON belge_imza_dogrulama FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON guvenlik_sunucu_envanteri, belge_imza_dogrulama TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE ON belge_imza_talebi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'belge_imza_talebi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Bilgi İşlem Müdürü', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Bekliyor', 'Belge e-imza sağlayıcısına gönderildi; imzacının imzası bekleniyor.', 'E-imzaya gönderilince', 'Sağlayıcı sonucu bildirince İmzalandı veya Reddedildi', ARRAY['İmzalandı', 'Reddedildi']::text[]),
             ('İmzalandı', 'İmzalı belge kayda bağlandı.', 'Sağlayıcı imzalı belgeyi gönderince', 'Son durum', '{}'::text[]),
             ('Reddedildi', 'İmza atılmadı veya talep sağlayıcıya iletilemedi.', 'İmzacı reddedince veya iletim hatasında', 'Son durum; yeni talep ayrı kayıttır', '{}'::text[])) d(durum, anlam, giris, cikis, gecis);
