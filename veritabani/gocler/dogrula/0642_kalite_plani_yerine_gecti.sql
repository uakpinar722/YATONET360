SELECT pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'kalite_plani_durum_check')) LIKE '%Yerine Geçti%' AS tamam, 'DNT-162: kalite planı Yerine Geçti' AS ad;
