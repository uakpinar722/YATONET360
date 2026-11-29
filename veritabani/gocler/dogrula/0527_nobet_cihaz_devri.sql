SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'nobet_devri' AND column_name = 'cihazlar') AS tamam, 'nöbet devrinde cihazlar' AS ad;
