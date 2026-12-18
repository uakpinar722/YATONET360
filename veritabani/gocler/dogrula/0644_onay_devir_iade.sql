SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'onay_talebi' AND column_name = 'devreden_telefon') AS tamam, 'DNT-166: onay devir iadesi' AS ad;
