SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sablon_metni' AND column_name = 'yerlesim') AS tamam, 'şablon metninde matbu yerleşim' AS ad;
