SELECT count(*) = 1 AS tamam, 'kalite planı onay zamanı' AS ad FROM information_schema.columns WHERE table_name = 'kalite_plani' AND column_name = 'onay_zamani';
SELECT count(*) = 1 AS tamam, 'kalite planı onay tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'kalite_plani_onay_zamani';
