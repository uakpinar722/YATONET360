SELECT count(*) = 4 AS tamam, 'kamera çekimi alanları' AS ad FROM information_schema.columns WHERE table_name = 'belge_surum' AND column_name IN ('kamera_cekimi', 'cekim_zamani', 'cekim_enlem', 'cekim_boylam');
SELECT count(*) = 1 AS tamam, 'çekim kilidi' AS ad FROM pg_trigger WHERE tgname = 'belge_cekim_kilidi';
