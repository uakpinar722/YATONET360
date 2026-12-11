SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'egitim_oturum_katilimci' AND column_name = 'olusturma_zamani') AS tamam, 'SIM-2: katılımcı zaman damgası' AS ad;
