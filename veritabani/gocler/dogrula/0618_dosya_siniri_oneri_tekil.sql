SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'dosya_siniri_onerisi_acik') AS tamam, 'DNT-46: onaydaki dosya sınırı önerisi tekil' AS ad;
