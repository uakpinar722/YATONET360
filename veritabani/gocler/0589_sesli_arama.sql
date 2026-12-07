-- YG-525, YG-529: Kritik talep ve veri ihlali şüphesinde ilgililer sistemce telefonla (santralin sesli arama / metin okuma servisi) da aranır; her arama kaydedilir.
CREATE TABLE sesli_arama (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olay_anahtari text NOT NULL,
  kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  numara text NOT NULL,
  metin text NOT NULL,
  sonuc text NOT NULL CHECK (sonuc IN ('Arandı', 'Bağlantı Tanımsız', 'Hata')),
  hata text,
  zaman timestamptz NOT NULL DEFAULT now(),
  UNIQUE (olay_anahtari, kullanici_ref)
);
CREATE TRIGGER sesli_arama_iz AFTER UPDATE OR DELETE ON sesli_arama FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON sesli_arama TO yatonet_uygulama;
