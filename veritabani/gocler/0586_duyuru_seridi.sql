-- YG-1542: web sitesi duyuru şeridi talebi (Olağanüstü Olay, bayram, planlı bakım), GMY onayı ve yayın durumu kaydı (BT ve Firma Yönetimi yayımlar ve kaldırır).
CREATE TABLE duyuru_seridi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tur text NOT NULL CHECK (tur IN ('Olağanüstü Olay', 'Bayram', 'Planlı Bakım', 'Diğer')),
  metin_tr text NOT NULL CHECK (length(trim(metin_tr)) BETWEEN 5 AND 400),
  metin_en text CHECK (metin_en IS NULL OR length(trim(metin_en)) BETWEEN 5 AND 400),
  baslangic timestamptz NOT NULL,
  bitis timestamptz,
  durum text NOT NULL DEFAULT 'Onay Bekliyor' CHECK (durum IN ('Onay Bekliyor', 'Onaylandı', 'Yayında', 'Kaldırıldı', 'İade Edildi')),
  talep_eden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  onaylayan_ref text REFERENCES kullanici_hesabi (kimlik),
  onay_zamani timestamptz,
  iade_gerekcesi text,
  yayinlayan_ref text REFERENCES kullanici_hesabi (kimlik),
  yayin_zamani timestamptz,
  kaldiran_ref text REFERENCES kullanici_hesabi (kimlik),
  kaldirma_zamani timestamptz,
  olaganustu_donem_ref uuid,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK (bitis IS NULL OR bitis > baslangic)
);
CREATE TRIGGER duyuru_seridi_iz AFTER UPDATE OR DELETE ON duyuru_seridi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON duyuru_seridi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'duyuru_seridi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, d.durum = 'İade Edildi', false, NULL, NULL
FROM (VALUES ('Onay Bekliyor', 'Şerit talebi Genel Müdür Yardımcısının onayını bekliyor.', 'Direktör talep edince veya Olağanüstü Olay Dönemi ilan edilince', 'GMY onaylarsa Onaylandı, iade ederse İade Edildi', 'Genel Müdür Yardımcısı', ARRAY['Onaylandı', 'İade Edildi']::text[]),
             ('Onaylandı', 'Şerit onaylandı; yayımlanması bekleniyor.', 'GMY onaylayınca', 'BT ve Firma Yönetimi yayımlayınca Yayında', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', ARRAY['Yayında', 'Kaldırıldı']::text[]),
             ('Yayında', 'Şerit web sitesinde yayında.', 'Yayım kaydedilince', 'Kaldırılınca Kaldırıldı', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', ARRAY['Kaldırıldı']::text[]),
             ('Kaldırıldı', 'Şerit yayından kaldırıldı.', 'Kaldırma kaydedilince', 'Son durum', 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', '{}'::text[]),
             ('İade Edildi', 'Talep gerekçeyle iade edildi.', 'GMY iade edince', 'Son durum; yeni talep ayrı kayıttır', 'Genel Müdür Yardımcısı', '{}'::text[])) d(durum, anlam, giris, cikis, rol, gecis);
