-- YG-513: sağlayıcı teslim raporu (gönderildi → teslim edildi → okundu; başarısız). Sağlayıcı ileti kimliğiyle eşleşir.
ALTER TABLE gonderim ADD COLUMN saglayici_kimligi text, ADD COLUMN teslim_durumu text CHECK (teslim_durumu IN ('Teslim Edildi', 'Okundu', 'Başarısız')), ADD COLUMN teslim_zamani timestamptz, ADD COLUMN okunma_zamani timestamptz, ADD COLUMN teslim_hatasi text;
CREATE INDEX gonderim_saglayici ON gonderim (saglayici_kimligi) WHERE saglayici_kimligi IS NOT NULL;
GRANT UPDATE (saglayici_kimligi, teslim_durumu, teslim_zamani, okunma_zamani, teslim_hatasi) ON gonderim TO yatonet_uygulama;

-- YG-1330, YG-1662: WhatsApp Business Platform onaylı şablon kütüphanesi. Değişikliği Bilgi İşlem Müdürü önerir, Bilgi Teknolojileri ve Firma Yönetimi Direktörü onaylar.
CREATE TABLE whatsapp_sablonu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bld_kodu text NOT NULL,
  dil text NOT NULL CHECK (dil IN ('tr', 'en')),
  meta_adi text NOT NULL CHECK (meta_adi ~ '^[a-z0-9_]{1,512}$'),
  parametreler text[] NOT NULL DEFAULT '{}',
  durum text NOT NULL DEFAULT 'Onay Bekliyor' CHECK (durum IN ('Onay Bekliyor', 'Onaylandı', 'İade Edildi', 'Pasif')),
  gerekce text NOT NULL,
  oneren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  onaylayan_ref text REFERENCES kullanici_hesabi (kimlik),
  onay_zamani timestamptz,
  is_karti_ref uuid,
  olusturma_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX whatsapp_sablonu_gecerli ON whatsapp_sablonu (bld_kodu, dil) WHERE durum = 'Onaylandı';
CREATE TRIGGER whatsapp_sablonu_iz AFTER UPDATE OR DELETE ON whatsapp_sablonu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON whatsapp_sablonu TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'whatsapp_sablonu', d.durum, (SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.giris, d.cikis, 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Onay Bekliyor', 'Bilgi İşlem Müdürü şablonu Onaya Gönder ile önerince', 'Direktör onaylarsa Onaylandı, iade ederse İade Edildi', ARRAY['Onaylandı', 'İade Edildi']::text[]),
             ('Onaylandı', 'Direktör onaylayınca (aynı BLD ve dildeki önceki şablon Pasif olur)', 'Yerine yeni şablon onaylanınca Pasif', ARRAY['Pasif']::text[]),
             ('İade Edildi', 'Direktör gerekçeyle iade edince', 'Son durum; yeni öneri ayrı kayıttır', '{}'::text[]),
             ('Pasif', 'Yerine yeni şablon onaylanınca', 'Son durum', '{}'::text[])) d(durum, giris, cikis, gecis);

-- YG-517: telefon numarası değişince doğrulama düşer (güncellik).
CREATE OR REPLACE FUNCTION dosya_tarafi_numara_dogrulama() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.telefon IS DISTINCT FROM NEW.telefon THEN NEW.iletisim_dogrulandi := false; NEW.iletisim_dogrulama_zamani := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dosya_tarafi_numara_dogrulama BEFORE UPDATE OF telefon ON dosya_tarafi FOR EACH ROW EXECUTE FUNCTION dosya_tarafi_numara_dogrulama();

-- YG-1520: kaydı durdurma anı ve durduran (görüşme sürer, kayıt durur).
ALTER TABLE gorusme_ses_kaydi ADD COLUMN kayit_durdurma_zamani timestamptz, ADD COLUMN durduran_ref text REFERENCES kullanici_hesabi (kimlik);
