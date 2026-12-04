-- YG-1324: piyasa bilgi kuru (EUR, USD, GBP) ayrı servisten alınır; yalnız bilgi amaçlıdır, hiçbir hesapta kullanılmaz (hesaplar TCMB satış kurundadır).
CREATE TABLE piyasa_kuru (
  para_birimi text NOT NULL CHECK (para_birimi IN ('EUR', 'USD', 'GBP')),
  kur numeric(12,4) NOT NULL CHECK (kur > 0),
  zaman timestamptz NOT NULL DEFAULT now(),
  kaynak text NOT NULL,
  PRIMARY KEY (para_birimi, zaman)
);
GRANT SELECT, INSERT, DELETE ON piyasa_kuru TO yatonet_uygulama;
