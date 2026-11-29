SELECT to_regclass('goruntuleme_izi') IS NOT NULL AS tamam, 'goruntuleme_izi tablosu' AS ad;
SELECT CASE WHEN to_regclass('goruntuleme_izi') IS NULL THEN false ELSE has_table_privilege('yatonet_uygulama', 'goruntuleme_izi', 'INSERT') END AS tamam, 'uygulama rolü yazabilir' AS ad;
SELECT EXISTS (SELECT 1 FROM degisiklik_izi_disi WHERE tablo = 'goruntuleme_izi') AS tamam, 'değişiklik izi istisnasına gerekçeli kayıt' AS ad;
