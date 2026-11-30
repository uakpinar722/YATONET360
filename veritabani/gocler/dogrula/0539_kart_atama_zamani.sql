SELECT count(*) = 1 AS tamam, 'iş kartı atama anı' AS ad FROM information_schema.columns WHERE table_name = 'is_karti' AND column_name = 'atama_zamani' AND is_nullable = 'NO';
