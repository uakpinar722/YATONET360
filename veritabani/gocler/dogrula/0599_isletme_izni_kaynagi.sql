SELECT count(*) = 2 AS tamam, 'işletme izni kaynağı' AS ad FROM information_schema.columns WHERE table_name = 'firma_tesisi' AND column_name IN ('izin_kaynagi', 'izin_belge_ref');
