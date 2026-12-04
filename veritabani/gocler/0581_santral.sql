-- YG-1509, YG-1510, YG-1665, YG-263, YG-1686: bulut santral bağlantısı. Gelen/giden aramalar kaydedilir; firma ve sigorta numaralarında anons ve kayıt yapılmaz;
-- kayıt eşleşen dosyaya Görüşme Ses Kaydı olarak bağlanır; dosyadan "Ara" kurumsal santral üzerinden kullanıcının dahilisinden yapılır.
CREATE TABLE santral_dahili (
  kullanici_ref text PRIMARY KEY REFERENCES kullanici_hesabi (kimlik),
  dahili text NOT NULL UNIQUE CHECK (dahili ~ '^[0-9]{2,8}$'),
  giren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE santral_cagri (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cagri_kimligi text UNIQUE,
  yon text NOT NULL CHECK (yon IN ('Gelen', 'Giden')),
  numara text NOT NULL,
  dahili text,
  kullanici_ref text REFERENCES kullanici_hesabi (kimlik),
  dosya_ref uuid REFERENCES dosya (kimlik),
  karsi_taraf_rolu text,
  kayit_alinir boolean NOT NULL,
  istisna_nedeni text CHECK (istisna_nedeni IN ('Firma Numarası', 'Sigorta Numarası')),
  baslangic timestamptz NOT NULL DEFAULT now(),
  bitis timestamptz,
  sure_sn integer,
  kayit_durduruldu boolean NOT NULL DEFAULT false,
  kayit_durdurma_zamani timestamptz,
  durduran_ref text REFERENCES kullanici_hesabi (kimlik),
  kayit_adresi text,
  ses_kaydi_ref uuid REFERENCES gorusme_ses_kaydi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT santral_cagri_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  CHECK (kayit_alinir OR istisna_nedeni IS NOT NULL)
);
CREATE INDEX santral_cagri_baslangic ON santral_cagri (baslangic DESC);
CREATE TRIGGER santral_cagri_iz AFTER UPDATE OR DELETE ON santral_cagri FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER santral_dahili_iz AFTER UPDATE OR DELETE ON santral_dahili FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON santral_cagri TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE, DELETE ON santral_dahili TO yatonet_uygulama;
