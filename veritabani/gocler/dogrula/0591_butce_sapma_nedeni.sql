SELECT count(*) = 3 AS tamam, 'bütçe sapma nedeni' AS ad FROM information_schema.columns WHERE table_name = 'dosya_butcesi' AND column_name LIKE 'sapma_nedeni%';
