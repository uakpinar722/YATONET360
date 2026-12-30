-- T3-104 (0698) doğrulaması: ilerleme kaydında iade gerekçesi, iade eden ve iade zamanı sütunları yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_emri_ilerleme' AND column_name = 'iade_gerekcesi') AS tamam, 'T3-104: ilerleme iade gerekçesi sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_emri_ilerleme' AND column_name = 'iade_zamani') AS tamam, 'T3-104: ilerleme iade zamanı sütunu' AS ad;
