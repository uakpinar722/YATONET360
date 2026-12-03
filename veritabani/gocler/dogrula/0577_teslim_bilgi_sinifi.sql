SELECT count(*) = 1 AS tamam, 'teslim kaydı bilgi sınıfı' AS ad FROM information_schema.columns WHERE table_name = 'teslim_kaydi' AND column_name = 'bilgi_sinifi';
