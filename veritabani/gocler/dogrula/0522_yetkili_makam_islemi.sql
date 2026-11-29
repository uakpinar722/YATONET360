SELECT to_regclass('yetkili_makam_islemi') IS NOT NULL AS tamam, 'yetkili makam işlemi tablosu' AS ad;
SELECT count(*) = 1 AS tamam, 'değişiklik izi tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'yetkili_makam_islemi_iz';
SELECT CASE WHEN to_regclass('yetkili_makam_islemi') IS NULL THEN false ELSE has_table_privilege('yatonet_uygulama', 'yetkili_makam_islemi', 'INSERT') END AS tamam, 'uygulama rolü yazabilir' AS ad;
