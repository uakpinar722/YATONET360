SELECT count(*) = 2 AS tamam, 'gelen ileti ve akıllı bağlantı tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('gelen_ileti', 'akilli_baglanti');
SELECT count(*) = 2 AS tamam, 'kullanıcı cihaz türü sütunları' AS ad FROM information_schema.columns WHERE table_name = 'kullanici_hesabi' AND column_name IN ('cihaz_turu', 'cihaz_turu_zamani');
SELECT count(*) = 2 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('gelen_ileti_iz', 'akilli_baglanti_iz');
