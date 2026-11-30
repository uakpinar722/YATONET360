SELECT to_regclass('onay_yetkisi') IS NOT NULL AS tamam, 'onay yetkisi tablosu' AS ad;
SELECT to_regclass('gumruk_musaviri_talimati') IS NOT NULL AS tamam, 'gümrük müşaviri talimatı tablosu' AS ad;
SELECT count(*) = 2 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('onay_yetkisi_iz', 'gumruk_musaviri_talimati_iz');
SELECT count(*) = 1 AS tamam, 'Koşullu Kabul 80 parametre sürümü' AS ad FROM karne_parametresi WHERE deger->>'kosullu_kabul' = '80';
SELECT NOT EXISTS (SELECT 1 FROM uyum_kurali WHERE mum_no = 'MUM-031' AND olay_kodu IS NULL) AS tamam, 'ETBİS yayın olayı' AS ad;
