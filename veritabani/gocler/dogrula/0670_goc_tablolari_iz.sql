-- 0670 doğrulaması: iki göç tablosunda zaman damgası ve değişiklik izi vardır.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name IN ('birim_gocu_0666', 'karne_gocu_0668') AND column_name = 'olusturma_zamani') = 2
  AND (SELECT count(*) FROM pg_trigger WHERE tgname IN ('birim_gocu_0666_iz', 'karne_gocu_0668_iz')) = 2 AS tamam, '0670: göç tabloları izli' AS ad;
