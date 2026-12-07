SELECT count(*) = 1 AS tamam, 'ek teklif ek süre' AS ad FROM information_schema.columns WHERE table_name = 'fiyat_teklifi' AND column_name = 'ek_sure_gun';
