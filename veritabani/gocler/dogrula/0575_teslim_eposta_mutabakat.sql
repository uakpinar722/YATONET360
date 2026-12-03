SELECT count(*) = 1 AS tamam, 'aylık mutabakat tablosu' AS ad FROM information_schema.tables WHERE table_name = 'aylik_mutabakat';
SELECT count(*) = 1 AS tamam, 'teslim kurumsal e-posta bağı' AS ad FROM information_schema.columns WHERE table_name = 'teslim_kaydi' AND column_name = 'kurumsal_eposta_ref';
