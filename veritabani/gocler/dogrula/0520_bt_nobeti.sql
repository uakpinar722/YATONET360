SELECT pg_get_constraintdef(oid) LIKE '%BT%' AS tamam, 'nöbet vardiyasında BT katmanı' AS ad FROM pg_constraint WHERE conname = 'nobet_vardiyasi_katman_check';
