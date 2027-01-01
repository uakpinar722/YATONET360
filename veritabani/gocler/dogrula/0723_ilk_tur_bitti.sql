-- K33 (0723) doğrulaması: kullanici_hesabi.ilk_tur_bitti vardır, varsayılanı false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kullanici_hesabi' AND column_name = 'ilk_tur_bitti' AND column_default = 'false') AS tamam, 'K33: kullanici_hesabi.ilk_tur_bitti' AS ad;
