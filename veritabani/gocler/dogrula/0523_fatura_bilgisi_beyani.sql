SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'yat' AND column_name = 'fatura_bilgisi_beyani') AS tamam, 'yatta beyan edilen fatura bilgisi' AS ad;
