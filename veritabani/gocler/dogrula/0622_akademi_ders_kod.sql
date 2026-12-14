SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'akademi_ders' AND column_name = 'kod') AS tamam, 'EGT-1: akademi ders kodu' AS ad;
