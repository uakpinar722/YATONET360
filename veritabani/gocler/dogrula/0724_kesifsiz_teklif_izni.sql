-- K34 (0724) doğrulaması: dosya.kesifsiz_teklif_izni vardır ve jsonb türündedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya' AND column_name = 'kesifsiz_teklif_izni' AND data_type = 'jsonb') AS tamam, 'K34: dosya.kesifsiz_teklif_izni' AS ad;
