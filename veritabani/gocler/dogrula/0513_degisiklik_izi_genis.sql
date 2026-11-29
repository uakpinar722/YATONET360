SELECT count(*) = 0 AS tamam, 'izsiz tablo kalmadı' AS ad FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname NOT IN (SELECT tablo FROM degisiklik_izi_disi) AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = c.oid AND g.tgname = c.relname || '_iz');
