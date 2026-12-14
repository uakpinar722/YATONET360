SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'guvenilir_cihaz') AS tamam, 'BH-1: hatırlanan cihaz' AS ad;
