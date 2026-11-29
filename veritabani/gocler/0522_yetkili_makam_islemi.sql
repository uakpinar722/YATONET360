-- YG-1446, YG-1505 (BLD-83, D-052): yat için yetkili makam işlemi dosyaya kaydedilir; açık iş emrinin firmasına BLD-83 gider, Hukuk ve Uyum Direktörü değerlendirir.
CREATE TABLE yetkili_makam_islemi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), dosya_ref uuid NOT NULL REFERENCES dosya (kimlik), makam text NOT NULL CHECK (length(trim(makam)) > 0), islem text NOT NULL CHECK (length(trim(islem)) > 0),
  islem_tarihi date NOT NULL, aciklama text, belge_ref uuid REFERENCES belge (kimlik), kaydeden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX yetkili_makam_islemi_dosya ON yetkili_makam_islemi (dosya_ref);
CREATE TRIGGER yetkili_makam_islemi_iz AFTER UPDATE OR DELETE ON yetkili_makam_islemi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON yetkili_makam_islemi TO yatonet_uygulama;
