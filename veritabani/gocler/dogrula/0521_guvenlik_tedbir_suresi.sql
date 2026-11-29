SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'guvenlik_tedbiri' AND column_name = 'bitis') AS tamam, 'güvenlik tedbirinde süre' AS ad;
