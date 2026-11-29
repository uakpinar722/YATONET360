SELECT to_regclass('api_surumu') IS NOT NULL AND to_regclass('entegrasyon_anahtari') IS NOT NULL AS tamam, 'API sürüm ve anahtar tabloları' AS ad;
SELECT count(*) = 2 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('api_surumu_iz', 'entegrasyon_anahtari_iz');
SELECT EXISTS (SELECT 1 FROM api_surumu WHERE surum = 1) AS tamam, 'ilk API sürümü' AS ad;
