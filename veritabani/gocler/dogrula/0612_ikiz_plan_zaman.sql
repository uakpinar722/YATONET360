SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ikiz_gorev_plani' AND column_name = 'olusturma_zamani') AS tamam, 'İkiz görev planı zaman damgası' AS ad;
