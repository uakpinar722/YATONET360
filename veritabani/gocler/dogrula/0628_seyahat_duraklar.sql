SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'seyahat_talebi' AND column_name = 'duraklar') AS tamam, 'Seyahat ara durakları' AS ad;
