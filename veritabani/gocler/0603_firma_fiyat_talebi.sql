-- TST-4 bulgusu (V-1316): yurt dışı dosyada keşif LGM Teknik Uzmanınca yapıldığından firmaya keşif iş emri açılmaz (YG-1486);
-- onaylı kapsamın fiyatlandırılması için Çözüm Ortağına fiyat talebi gönderilir. Talep gönderilen firma kapsamı görür ve fiyat girer.
CREATE TABLE firma_fiyat_talebi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  kurulus_ref uuid NOT NULL REFERENCES kurulus (kimlik),
  talep_eden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  guncelleme_zamani timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dosya_ref, kurulus_ref)
);
CREATE TRIGGER firma_fiyat_talebi_iz AFTER UPDATE OR DELETE ON firma_fiyat_talebi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON firma_fiyat_talebi TO yatonet_uygulama;
