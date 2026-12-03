SELECT count(*) = 2 AS tamam, 'paydaş ve numara doğrulama tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('paydas_kaydi', 'numara_dogrulama');
SELECT count(*) = 2 AS tamam, 'paydaş durumları sözlükte' AS ad FROM durum_sozlugu WHERE kayit_turu = 'paydas_kaydi';
SELECT count(*) = 1 AS tamam, 'platform bildirimi kaynağı' AS ad FROM pg_constraint WHERE conname = 'sosyal_medya_kaydi_kaynak_check' AND pg_get_constraintdef(oid) LIKE '%Platform Bildirimi%';
