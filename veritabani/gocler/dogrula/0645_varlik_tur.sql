SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'varlik' AND column_name = 'tur_aciklama') AS tamam, 'Varlık türü Demirbaş ve Cihaz, Diğer' AS ad;
