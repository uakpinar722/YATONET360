-- YG-1118: her veritabanı kurulduğu ortamla etiketlenir (tek satır). Uygulama başka ortamın veritabanına veya başka anahtarla açılmaz;
-- üretim veritabanına ilk kurulumdan sonraki göçler yalnız onaylı değişiklik biletiyle uygulanır ve dağıtım kaydına yazılır.
CREATE TABLE ortam_etiketi (
  tek boolean PRIMARY KEY DEFAULT true CHECK (tek), ortam text NOT NULL CHECK (ortam IN ('gelistirme', 'test', 'egitim', 'onuretim', 'uretim')),
  anahtar_ozeti text NOT NULL, kurulum_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dagitim_kaydi (
  kimlik bigserial PRIMARY KEY, ortam text NOT NULL, bilet_ref uuid REFERENCES degisiklik_bileti (kimlik), goc_sayisi integer NOT NULL, zaman timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON ortam_etiketi, dagitim_kaydi TO yatonet_uygulama;
