-- F2a (0673) doğrulaması: keşif paketi tablosu, değişiklik izi ve durum sözlüğü tanımları yerindedir.
SELECT to_regclass('kesif_paketi') IS NOT NULL AS tamam, 'F2a: keşif paketi tablosu' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'kesif_paketi_iz') AS tamam, 'F2a: keşif paketi değişiklik izi' AS ad;
SELECT (SELECT count(*) FROM durum_sozlugu WHERE kayit_turu = 'kesif_paketi') = 4 AS tamam, 'F2a: keşif paketi durum sözlüğü' AS ad;
