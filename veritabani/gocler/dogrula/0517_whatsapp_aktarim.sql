SELECT to_regclass('whatsapp_aktarimi') IS NOT NULL AND to_regclass('whatsapp_mesaji') IS NOT NULL AS tamam, 'aktarım tabloları' AS ad;
SELECT count(*) = 2 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('whatsapp_aktarimi_iz', 'whatsapp_mesaji_iz');
SELECT CASE WHEN to_regclass('whatsapp_mesaji') IS NULL THEN false ELSE has_table_privilege('yatonet_uygulama', 'whatsapp_mesaji', 'INSERT') END AS tamam, 'uygulama rolü yazabilir' AS ad;
