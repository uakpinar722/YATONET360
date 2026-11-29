-- YG-936: dış eğitim kurumlarından alınan sertifikalar geçerlilik süresiyle tutulur; Akademi ders ve simülasyon başarıları kişinin sertifika kayıtlarında birlikte görünür.
CREATE TABLE personel_sertifikasi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), personel_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), ad text NOT NULL CHECK (length(trim(ad)) > 0), veren text NOT NULL CHECK (length(trim(veren)) > 0),
  tarih date NOT NULL, gecerlilik_bitis date, belge_ref uuid REFERENCES belge (kimlik), kaydeden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(),
  CHECK (gecerlilik_bitis IS NULL OR gecerlilik_bitis >= tarih)
);
CREATE INDEX personel_sertifikasi_personel ON personel_sertifikasi (personel_ref);
CREATE TRIGGER personel_sertifikasi_iz AFTER UPDATE OR DELETE ON personel_sertifikasi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON personel_sertifikasi TO yatonet_uygulama;
