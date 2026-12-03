-- YG-1538, YG-568, YG-1508: kurumsal e-posta kutuları (info@, operasyon@, ticari@, teknik@, tedarik@, portal@) YATONET 360'a bağlanır.
-- Kutu erişimi birim bazlıdır; birim yöneticisi cevapsız e-postaları görür. Bağlantı bilgisi yalnız ortam dosyasındadır (EPOSTA_IMAP_*, EPOSTA_<KOD>_*).
CREATE TABLE eposta_kutusu (
  kod text PRIMARY KEY,
  birimler text[] NOT NULL,
  ek_roller text[] NOT NULL DEFAULT '{}',
  salt_okunur_roller text[] NOT NULL DEFAULT '{}',
  yonetici_rolleri text[] NOT NULL DEFAULT '{}',
  son_uid bigint NOT NULL DEFAULT 0,
  uid_gecerlilik bigint,
  son_esitleme timestamptz,
  son_hata text
);
INSERT INTO eposta_kutusu (kod, birimler, ek_roller, salt_okunur_roller, yonetici_rolleri) VALUES
  ('info', ARRAY['Müşteri ve Paydaş İlişkileri Müdürlüğü'], '{}', '{}', ARRAY['Müşteri ve Paydaş İlişkileri Müdürü']),
  ('operasyon', ARRAY['Operasyon Müdürlüğü'], '{}', ARRAY['Teknik ve Operasyon Direktörü'], ARRAY['Operasyon Müdürü']),
  ('ticari', ARRAY['Muhasebe ve Finans Müdürlüğü'], ARRAY['Ticari İşler Direktörü'], '{}', ARRAY['Muhasebe ve Finans Müdürü']),
  ('teknik', ARRAY['Teknik Müdürlük'], '{}', ARRAY['Teknik ve Operasyon Direktörü'], ARRAY['Teknik Müdür']),
  ('tedarik', ARRAY['Tedarik Yönetimi Müdürlüğü'], '{}', ARRAY['Teknik ve Operasyon Direktörü'], ARRAY['Tedarik Yönetimi Müdürü']),
  ('portal', ARRAY['Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğü', 'Bilgi İşlem Müdürlüğü', 'Firma Yönetimi Müdürlüğü'], '{}', '{}', ARRAY['Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Bilgi İşlem Müdürü', 'Firma Yönetimi Müdürü']);

CREATE TABLE gelen_eposta (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kutu text NOT NULL REFERENCES eposta_kutusu (kod),
  uid bigint,
  mesaj_kimligi text NOT NULL,
  gonderen text NOT NULL,
  gonderen_adi text,
  gonderen_turu text NOT NULL CHECK (gonderen_turu IN ('Dosya Tarafı', 'Personel', 'Kayıtlı Taraf', 'Kayıtsız')),
  konu text,
  metin text,
  ekler jsonb NOT NULL DEFAULT '[]'::jsonb,
  alinma_zamani timestamptz NOT NULL,
  kayit_zamani timestamptz NOT NULL DEFAULT now(),
  oncelik text NOT NULL DEFAULT 'Normal' CHECK (oncelik IN ('Kritik', 'Yüksek', 'Normal', 'Planlı')),
  kritik_sozcuk text,
  guvenlik_olayi boolean NOT NULL DEFAULT false,
  onerilen_dosyalar uuid[] NOT NULL DEFAULT '{}',
  aktarim_son_zamani timestamptz NOT NULL,
  durum text NOT NULL DEFAULT 'Bekliyor' CHECK (durum IN ('Bekliyor', 'Dosyaya Aktarıldı', 'Gelen Talep', 'Kapatıldı')),
  dosya_ref uuid REFERENCES dosya (kimlik),
  aktarim_zamani timestamptz,
  aktaran_ref text REFERENCES kullanici_hesabi (kimlik),
  kapanis_gerekcesi text,
  gelen_talep_ref uuid REFERENCES gelen_talep (kimlik),
  yanitlandi boolean NOT NULL DEFAULT false,
  otomatik_yanit text,
  silinecek boolean NOT NULL DEFAULT false,
  silinme_zamani timestamptz,
  uyari_zamani timestamptz,
  UNIQUE (kutu, mesaj_kimligi)
);
CREATE INDEX gelen_eposta_kutu ON gelen_eposta (kutu, durum, alinma_zamani);
CREATE INDEX gelen_eposta_dosya ON gelen_eposta (dosya_ref);
CREATE TRIGGER gelen_eposta_iz AFTER UPDATE OR DELETE ON gelen_eposta FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER eposta_kutusu_iz AFTER UPDATE OR DELETE ON eposta_kutusu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON gelen_eposta TO yatonet_uygulama;
GRANT SELECT ON eposta_kutusu TO yatonet_uygulama;
GRANT UPDATE (son_uid, uid_gecerlilik, son_esitleme, son_hata) ON eposta_kutusu TO yatonet_uygulama;

INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('gelen_eposta', 'Bekliyor', 'Kayıt bir işlem veya karar için sırada bekliyor.', 'Kurumsal kutuya kayıtlı adresten e-posta gelince', 'Dosyaya aktarılınca Dosyaya Aktarıldı; dosya işi değilse gerekçeyle Kapatıldı', 'Dosya Sorumlusu', ARRAY['Dosyaya Aktarıldı', 'Kapatıldı']::text[], false, false, 'Aktarım süresi geçince uyarı', NULL),
  ('gelen_eposta', 'Dosyaya Aktarıldı', 'E-posta ve ekleri dosyaya bağlandı; alınma ve aktarım zamanı ayrı tutulur.', 'Kutuya erişen kişi e-postayı dosyaya aktarınca', 'Son durum; değişmez', 'Dosya Sorumlusu', '{}'::text[], false, false, NULL, NULL),
  ('gelen_eposta', 'Gelen Talep', 'Kayıtsız adresin e-postası Gelen Talep kaydına bağlandı; yönlendirme Müşteri ve Paydaş İlişkileri Müdürlüğünde.', 'info@ kutusuna sicilde kayıtlı olmayan adresten e-posta gelince', 'Gelen Talep kaydında yönlendirilir; e-posta durumu değişmez', 'Müşteri ve Paydaş İlişkileri Müdürü', '{}'::text[], false, false, 'Onaylı karşılama iletisi (BLD-66 / BLD-66M)', NULL),
  ('gelen_eposta', 'Kapatıldı', 'E-posta dosya işi değildir; gerekçesiyle kapatıldı.', 'Kutuya erişen kişi gerekçe yazarak kapatınca', 'Son durum; değişmez', 'Dosya Sorumlusu', '{}'::text[], true, false, NULL, NULL);
