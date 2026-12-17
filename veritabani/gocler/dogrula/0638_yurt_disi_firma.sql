SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kurulus' AND column_name = 'yurt_disi_firma') AS tamam, 'MC-9: yurt dışı firma işareti' AS ad;
