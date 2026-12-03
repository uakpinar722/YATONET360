SELECT count(*) = 0 AS tamam, 'gönderimde tek durum alanı' AS ad FROM information_schema.columns WHERE table_name = 'gonderim' AND column_name = 'teslim_durumu';
