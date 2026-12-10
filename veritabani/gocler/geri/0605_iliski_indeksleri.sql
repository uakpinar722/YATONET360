-- 0605 geri dönüş: DNT-8 ile eklenen ilişki indeksleri kaldırılır.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'dnt8\_%' LOOP EXECUTE format('DROP INDEX IF EXISTS %I', r.indexname); END LOOP;
END $$;
