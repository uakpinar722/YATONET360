SELECT to_regclass('parcali_yukleme') IS NOT NULL AS tamam, 'parcali_yukleme tablosu' AS ad;
SELECT CASE WHEN to_regclass('parcali_yukleme') IS NULL THEN false ELSE has_table_privilege('yatonet_uygulama', 'parcali_yukleme', 'UPDATE') END AS tamam, 'uygulama rolü güncelleyebilir' AS ad;
SELECT EXISTS (SELECT 1 FROM degisiklik_izi_disi WHERE tablo = 'parcali_yukleme') AS tamam, 'değişiklik izi istisnasına gerekçeli kayıt' AS ad;
