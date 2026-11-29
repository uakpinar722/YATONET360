SELECT to_regclass('kurtarma_ek1') IS NOT NULL AS tamam, 'kurtarma Ek-1 tablosu' AS ad;
SELECT count(*) = 1 AS tamam, 'değişiklik izi tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'kurtarma_ek1_iz';
SELECT count(*) = 5 AS tamam, 'durum sözlüğü' AS ad FROM durum_sozlugu WHERE kayit_turu = 'kurtarma_ek1';
