SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sozlesme_kaydi' AND column_name = 'parametreler') AS tamam, 'sözleşme parametreleri' AS ad;
