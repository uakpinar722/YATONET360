SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya' AND column_name = 'musteri_turu_aciklama') AS tamam, 'MT-3: belirlenmemiş müşteri türü' AS ad;
