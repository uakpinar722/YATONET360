-- YG-501: WhatsApp "Sohbeti dışa aktar" dökümü dosyaya aktarılır; her iletinin yazanı ve saati korunur. Özgün dökümün özeti bütünlük için saklanır.
CREATE TABLE whatsapp_aktarimi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), dosya_ref uuid NOT NULL REFERENCES dosya (kimlik), dosya_adi text NOT NULL, ozet_sha256 text NOT NULL,
  mesaj_sayisi integer NOT NULL, ilk_zaman timestamptz, son_zaman timestamptz, aktaran_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dosya_ref, ozet_sha256)
);
CREATE TABLE whatsapp_mesaji (
  kimlik bigserial PRIMARY KEY, aktarim_ref uuid NOT NULL REFERENCES whatsapp_aktarimi (kimlik), dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  sira integer NOT NULL, zaman timestamptz NOT NULL, yazan text, metin text NOT NULL, UNIQUE (aktarim_ref, sira)
);
CREATE INDEX whatsapp_mesaji_dosya ON whatsapp_mesaji (dosya_ref, zaman);
GRANT SELECT, INSERT ON whatsapp_aktarimi, whatsapp_mesaji TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE whatsapp_mesaji_kimlik_seq TO yatonet_uygulama;
CREATE TRIGGER whatsapp_aktarimi_iz AFTER UPDATE OR DELETE ON whatsapp_aktarimi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER whatsapp_mesaji_iz AFTER UPDATE OR DELETE ON whatsapp_mesaji FOR EACH ROW EXECUTE FUNCTION kayit_iz();
