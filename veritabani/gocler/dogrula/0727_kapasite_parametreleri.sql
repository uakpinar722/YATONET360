-- K35 (0727) doğrulaması: üç kapasite parametresi vardır ve değerleri sıfırdan büyüktür.
SELECT (SELECT count(*) FROM sistem_parametresi WHERE kod IN ('kapasite_ds', 'kapasite_tu', 'kapasite_saha') AND deger > 0) = 3 AS tamam, 'K35: kapasite parametreleri' AS ad;
