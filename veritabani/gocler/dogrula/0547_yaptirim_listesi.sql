SELECT to_regclass('yaptirim_taramasi') IS NOT NULL AND to_regclass('yaptirim_listesi_kaydi') IS NOT NULL AS tamam, 'yaptırım tabloları' AS ad;
SELECT count(*) = 3 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname LIKE 'yaptirim_%_iz';
