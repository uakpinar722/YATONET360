SELECT to_regclass('faturasiz_is_bildirimi') IS NOT NULL AS tamam, 'faturasız iş bildirimi tablosu' AS ad;
SELECT count(*) = 1 AS tamam, 'değişiklik izi' AS ad FROM pg_trigger WHERE tgname = 'faturasiz_is_bildirimi_iz';
