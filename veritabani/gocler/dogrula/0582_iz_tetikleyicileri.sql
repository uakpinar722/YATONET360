SELECT count(*) = 2 AS tamam, 'piyasa kuru ve anlık bildirim izi' AS ad FROM pg_trigger WHERE tgname IN ('piyasa_kuru_iz', 'mobil_anlik_bildirim_iz');
