SELECT count(*) = 2 AS tamam, 'kur farkı faturası ve saha koordinasyonu' AS ad FROM information_schema.tables WHERE table_name IN ('kur_farki_faturasi', 'saha_koordinasyon_kaydi');
