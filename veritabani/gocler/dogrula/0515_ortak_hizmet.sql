SELECT count(*) = 2 AS tamam, 'görüntüleme izinde hizmet ve amaç' AS ad FROM information_schema.columns WHERE table_name = 'goruntuleme_izi' AND column_name IN ('hizmet', 'amac');
SELECT count(*) = 2 AS tamam, 'bildirimde amaç ve bilgi sınıfı' AS ad FROM information_schema.columns WHERE table_name = 'bildirim' AND column_name IN ('amac', 'bilgi_sinifi');
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'bildirim_sinifla' AND NOT tgisinternal) AS tamam, 'bildirim sınıflandırma tetikleyicisi' AS ad;
