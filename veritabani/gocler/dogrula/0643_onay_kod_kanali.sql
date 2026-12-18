SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'onay_talebi' AND column_name = 'kod_kanali') AS tamam, 'DNT-165: onay kod kanalı' AS ad;
