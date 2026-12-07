SELECT count(*) = 3 AS tamam, 'yazışma eki, konum ve kanal' AS ad FROM information_schema.columns WHERE table_name = 'dosya_yazismasi' AND column_name IN ('ek_belge_ref', 'konum', 'kanal');
