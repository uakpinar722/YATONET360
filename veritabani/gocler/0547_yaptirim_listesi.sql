-- YG-1294: yaptırım taraması otomatik yapılır. Hukuk ve Uyum Direktörü resmî listeyi (BM, AB, OFAC, MASAK vb.) dosya olarak yükler; sistem müşteri
-- ana kayıtlarını listeye karşı tarar. Olası eşleşme "İnceleme" olur ve Hukuk ve Uyum Direktörüne görev düşer; nihai karar kişide kalır.
-- Otomatik tarama elle verilmiş İnceleme veya Ret sonucunu Temiz'e çevirmez.
CREATE TABLE yaptirim_listesi_yukleme (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), liste text NOT NULL, dosya_adi text NOT NULL, ozet_sha256 text NOT NULL UNIQUE, kayit_sayisi integer NOT NULL,
  yukleyen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE yaptirim_listesi_kaydi (
  kimlik bigserial PRIMARY KEY, yukleme_ref uuid NOT NULL REFERENCES yaptirim_listesi_yukleme (kimlik), liste text NOT NULL, ad text NOT NULL, ad_sade text NOT NULL,
  ulke text, zaman timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX yaptirim_listesi_kaydi_ad ON yaptirim_listesi_kaydi (ad_sade);
CREATE TABLE yaptirim_taramasi (
  kimlik bigserial PRIMARY KEY, taraf_ref uuid NOT NULL REFERENCES taraf (kimlik), sonuc text NOT NULL CHECK (sonuc IN ('Eşleşme Yok', 'Olası Eşleşme')),
  eslesen_kayit_ref bigint REFERENCES yaptirim_listesi_kaydi (kimlik), eslesme_turu text, kaynak text NOT NULL CHECK (kaynak IN ('Otomatik', 'Liste Yüklemesi')), zaman timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX yaptirim_taramasi_taraf ON yaptirim_taramasi (taraf_ref, zaman DESC);
GRANT SELECT, INSERT ON yaptirim_listesi_yukleme, yaptirim_listesi_kaydi, yaptirim_taramasi TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE yaptirim_listesi_kaydi_kimlik_seq, yaptirim_taramasi_kimlik_seq TO yatonet_uygulama;
CREATE TRIGGER yaptirim_listesi_yukleme_iz AFTER UPDATE OR DELETE ON yaptirim_listesi_yukleme FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER yaptirim_listesi_kaydi_iz AFTER UPDATE OR DELETE ON yaptirim_listesi_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER yaptirim_taramasi_iz AFTER UPDATE OR DELETE ON yaptirim_taramasi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
