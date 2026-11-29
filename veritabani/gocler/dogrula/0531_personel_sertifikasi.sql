SELECT to_regclass('personel_sertifikasi') IS NOT NULL AS tamam, 'personel sertifika tablosu' AS ad;
SELECT count(*) = 1 AS tamam, 'değişiklik izi tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'personel_sertifikasi_iz';
