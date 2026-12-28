-- FKL-K6 (0688) doğrulaması: kart önerisinde iki makamın onay sütunları, kuyrukta program önerisi sütunu vardır.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'kart_onerisi' AND column_name IN ('om_onay_zamani', 'tm_onay_zamani', 'red_gerekcesi')) = 3
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'katalog_gelistirme_kaydi' AND column_name = 'oneriler') AS tamam,
  'FKL-K6: kartela önerisi ortak onay sütunları' AS ad;
