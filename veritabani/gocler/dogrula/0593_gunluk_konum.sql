SELECT count(*) = 2 AS tamam, 'günlük konum' AS ad FROM information_schema.columns WHERE table_name = 'firma_gunluk_kaydi' AND column_name LIKE 'konum_%';
