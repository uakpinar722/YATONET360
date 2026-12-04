-- YG-559, YG-484: tanıtım ve pazarlama iletisi yalnız kanal bazında ticari elektronik ileti onayı bulunan kişiye gider; onaysız kişiye gönderim sistemce engellenir
-- ve kaydedilir; her iletide imzalı ret bağlantısı bulunur. Metni Strateji ve Kurumsal Gelişim Direktörü hazırlar, CEO onaylar.
CREATE TABLE pazarlama_iletisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  konu text NOT NULL CHECK (length(trim(konu)) BETWEEN 3 AND 150),
  metin_tr text NOT NULL CHECK (length(trim(metin_tr)) BETWEEN 10 AND 1000),
  metin_en text CHECK (metin_en IS NULL OR length(trim(metin_en)) BETWEEN 10 AND 1000),
  kanallar text[] NOT NULL CHECK (cardinality(kanallar) > 0 AND kanallar <@ ARRAY['SMS', 'E-posta', 'WhatsApp']),
  durum text NOT NULL DEFAULT 'Onay Bekliyor' CHECK (durum IN ('Onay Bekliyor', 'Onaylandı', 'Gönderildi', 'İade Edildi')),
  hazirlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  onaylayan_ref text REFERENCES kullanici_hesabi (kimlik),
  onay_zamani timestamptz,
  gonderen_ref text REFERENCES kullanici_hesabi (kimlik),
  gonderim_zamani timestamptz,
  olusturma_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE pazarlama_gonderimi (
  ileti_ref uuid NOT NULL REFERENCES pazarlama_iletisi (kimlik),
  kisi_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  kanal text NOT NULL CHECK (kanal IN ('SMS', 'E-posta', 'WhatsApp')),
  sonuc text NOT NULL CHECK (sonuc IN ('Kuyruğa Alındı', 'Engellendi')),
  neden text,
  zaman timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ileti_ref, kisi_ref, kanal)
);
CREATE TRIGGER pazarlama_iletisi_iz AFTER UPDATE OR DELETE ON pazarlama_iletisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER pazarlama_gonderimi_iz AFTER UPDATE OR DELETE ON pazarlama_gonderimi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON pazarlama_iletisi, pazarlama_gonderimi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'pazarlama_iletisi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, false, false, NULL, NULL
FROM (VALUES ('Onay Bekliyor', 'Pazarlama iletisi CEO onayını bekliyor.', 'Direktör hazırlayıp onaya gönderince', 'CEO onaylarsa Onaylandı, iade ederse İade Edildi', 'CEO', ARRAY['Onaylandı', 'İade Edildi']::text[]),
             ('Onaylandı', 'İleti onaylandı; gönderim bekleniyor.', 'CEO onaylayınca', 'Gönderim yapılınca Gönderildi', 'Strateji ve Kurumsal Gelişim Direktörü', ARRAY['Gönderildi']::text[]),
             ('Gönderildi', 'İleti onaylı alıcılara kuyruğa alındı; onaysızlar engellendi.', 'Gönder ile', 'Son durum', 'Strateji ve Kurumsal Gelişim Direktörü', '{}'::text[]),
             ('İade Edildi', 'Talep gerekçeyle iade edildi.', 'CEO iade edince', 'Son durum; yeni ileti ayrı kayıttır', 'CEO', '{}'::text[])) d(durum, anlam, giris, cikis, rol, gecis);
