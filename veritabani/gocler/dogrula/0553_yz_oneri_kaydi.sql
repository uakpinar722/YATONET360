SELECT to_regclass('yz_oneri_kaydi') IS NOT NULL AND to_regclass('yz_oneri_duzeltme') IS NOT NULL AS tamam, 'yapay zekâ öneri kaydı tabloları' AS ad;
SELECT count(*) = 1 AS tamam, 'yapay zekâ öneri değişiklik izi' AS ad FROM pg_trigger WHERE tgname = 'yz_oneri_kaydi_iz';
