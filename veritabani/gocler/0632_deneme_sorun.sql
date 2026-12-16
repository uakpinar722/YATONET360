-- DGR-2 (CEO 16.12.2026): deneme senaryoları program içinde; deneme kişisi adımda karşılaştığı sorunu ekran görüntüsüyle bildirir, bildirim CEO'ya gider.
-- Tablo yalnız deneme ortamında (deneme girişi açıkken) doldurulur; üretimde uç noktalar kapalıdır.
CREATE SEQUENCE deneme_sorunu_no;
CREATE TABLE deneme_sorunu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sorun_no text NOT NULL UNIQUE DEFAULT ('DS-' || lpad(nextval('deneme_sorunu_no')::text, 4, '0')),
  senaryo_kod text NOT NULL,
  adim_no int NOT NULL CHECK (adim_no >= 1),
  aciklama text NOT NULL CHECK (length(trim(aciklama)) >= 5),
  gorsel bytea,
  gorsel_turu text CHECK (gorsel_turu IN ('image/png', 'image/jpeg', 'image/webp')),
  gorsel_boyutu int CHECK (gorsel_boyutu <= 5242880),
  bildiren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  durum text NOT NULL DEFAULT 'Açık' CHECK (durum IN ('Açık', 'İletildi', 'Çözüldü', 'Geçersiz')),
  durum_notu text,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  guncelleme_zamani timestamptz,
  CHECK ((gorsel IS NULL) = (gorsel_turu IS NULL))
);
GRANT SELECT, INSERT, UPDATE ON deneme_sorunu TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE deneme_sorunu_no TO yatonet_uygulama;
CREATE TRIGGER deneme_sorunu_iz AFTER UPDATE OR DELETE ON deneme_sorunu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'deneme_sorunu', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'CEO', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Açık', 'Deneme sorunu bildirildi; CEO incelemesini bekliyor.', 'Deneme kişisi bir senaryo adımında Sorun Bildir ile kaydedince', 'CEO sorunu iletince, çözüldü veya geçersiz işaretleyince', ARRAY['İletildi', 'Çözüldü', 'Geçersiz']::text[]),
             ('İletildi', 'Deneme sorunu düzeltilmek üzere iletildi.', 'CEO sorunu düzeltme için iletince', 'Düzeltme deneme ortamına yüklenince Çözüldü; yeniden değerlendirilince Geçersiz', ARRAY['Çözüldü', 'Geçersiz']::text[]),
             ('Çözüldü', 'Deneme sorunu giderildi.', 'Düzeltme deneme ortamında doğrulanınca', 'Sorun yinelenirse yeniden İletildi', ARRAY['İletildi']::text[]),
             ('Geçersiz', 'Kayıt sonuçlanmadan geçersiz kılındı; sonuç doğurmaz.', 'Bildirim sorun değilse veya mükerrerse', 'Yok', '{}'::text[])) d(durum, anlam, giris, cikis, gecis)
ON CONFLICT DO NOTHING;
