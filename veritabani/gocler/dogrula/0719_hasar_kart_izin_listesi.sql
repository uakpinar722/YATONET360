-- K32 (0719) doğrulaması: is_karti.bugun_disi vardır, varsayılanı false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_karti' AND column_name = 'bugun_disi' AND column_default = 'false') AS tamam, 'K32: is_karti.bugun_disi' AS ad;
