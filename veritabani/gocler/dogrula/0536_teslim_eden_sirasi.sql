SELECT count(*) = 2 AS tamam, 'teslim eden rolü ve başlatan' AS ad FROM information_schema.columns WHERE table_name = 'teslim_kaydi' AND column_name IN ('teslim_eden_rolu', 'baslatan_ref');
