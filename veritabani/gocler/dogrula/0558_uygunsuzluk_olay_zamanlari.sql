SELECT count(*) = 2 AS tamam, 'uygunsuzluk olay zamanı sütunları' AS ad FROM information_schema.columns WHERE table_name = 'uygunsuzluk' AND column_name IN ('duzeltme_bildirim_zamani', 'yeniden_kontrol_zamani');
SELECT count(*) = 1 AS tamam, 'uygunsuzluk olay zamanı tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'uygunsuzluk_olay_zamani';
