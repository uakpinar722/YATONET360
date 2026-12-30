-- KAN-1 (0697) doğrulaması: Diğer kanal sütunu ve kısıtları yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'belge' AND column_name = 'kaynak_kanali_diger') AS tamam, 'KAN-1: belge Diğer kanal adı sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'belge_kaynak_kanali_check' AND pg_get_constraintdef(oid) LIKE '%Diğer%') AS tamam, 'KAN-1: kanal kısıtında Diğer' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'belge_kaynak_kanali_diger_check') AS tamam, 'KAN-1: Diğer kanalda ad zorunlu' AS ad;
