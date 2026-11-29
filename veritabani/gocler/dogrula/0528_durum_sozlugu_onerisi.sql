SELECT to_regclass('durum_sozlugu_onerisi') IS NOT NULL AS tamam, 'durum sözlüğü öneri tablosu' AS ad;
SELECT count(*) = 3 AS tamam, 'durum sözlüğü' AS ad FROM durum_sozlugu WHERE kayit_turu = 'durum_sozlugu_onerisi';
SELECT count(*) = 1 AS tamam, 'değişiklik izi tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'durum_sozlugu_onerisi_iz';
