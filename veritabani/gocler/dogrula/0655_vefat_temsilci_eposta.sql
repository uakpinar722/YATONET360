SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya' AND column_name = 'vefat_temsilci_eposta') AS tamam, 'DNT-Ö12: vefat temsilcisi e-postası' AS ad;
