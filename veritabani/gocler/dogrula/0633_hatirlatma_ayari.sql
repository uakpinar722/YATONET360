SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kullanici_hesabi' AND column_name = 'hatirlatma_ayari') AS tamam, 'Hatırlatma ayarı' AS ad;
