SELECT count(*) = 1 AS tamam, 'platform kaydında giren denetimi' AS ad FROM pg_constraint WHERE conname = 'sosyal_medya_kaydi_giren_check';
