-- YG-1283: sistem kesintisinde kurumsal telefon ve e-postayla yürütülen iş, sistem açılınca dosyaya gerçek zamanıyla işlenir (giriş zamanı ayrı tutulur).
CREATE TABLE kesinti_kaydi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  tur text NOT NULL CHECK (tur IN ('Telefon Görüşmesi', 'E-posta', 'Saha İşlemi', 'Karar', 'Diğer')),
  gercek_zaman timestamptz NOT NULL,
  aciklama text NOT NULL CHECK (length(trim(aciklama)) BETWEEN 5 AND 4000),
  olay_ref uuid,
  giren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  giris_zamani timestamptz NOT NULL DEFAULT now(),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT kesinti_kaydi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  CHECK (gercek_zaman <= giris_zamani)
);
CREATE TRIGGER kesinti_kaydi_iz AFTER UPDATE OR DELETE ON kesinti_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON kesinti_kaydi TO yatonet_uygulama;
