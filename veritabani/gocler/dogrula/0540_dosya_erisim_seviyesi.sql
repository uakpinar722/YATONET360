SELECT count(*) = 1 AS tamam, 'dosya erişim düzeyi kısıtı' AS ad FROM pg_constraint WHERE conname = 'dosya_erisim_seviyesi_sinif';
