-- F3 (0677) doğrulaması: dosya ekibi önerisi tablosu, değişiklik izi ve durum sözlüğü tanımları yerindedir.
SELECT to_regclass('dosya_ekip_onerisi') IS NOT NULL AS tamam, 'F3: dosya ekibi önerisi tablosu' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'dosya_ekip_onerisi_iz') AS tamam, 'F3: dosya ekibi önerisi değişiklik izi' AS ad;
SELECT (SELECT count(*) FROM durum_sozlugu WHERE kayit_turu = 'dosya_ekip_onerisi') = 5 AS tamam, 'F3: dosya ekibi önerisi durum sözlüğü' AS ad;
