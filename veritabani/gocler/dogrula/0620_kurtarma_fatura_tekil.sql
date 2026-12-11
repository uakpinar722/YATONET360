SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'kurtarma_saglayici_faturasi_tek') AS tamam, 'DNT-52: sağlayıcı fatura numarası tekil' AS ad;
