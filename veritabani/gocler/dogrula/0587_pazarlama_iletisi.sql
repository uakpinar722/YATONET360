SELECT count(*) = 2 AS tamam, 'pazarlama iletisi tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('pazarlama_iletisi', 'pazarlama_gonderimi');
