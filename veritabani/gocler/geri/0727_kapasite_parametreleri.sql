-- 0727 geri dönüş: kapasite parametre satırları kaldırılır; program kod içindeki aynı değerleri kullanır.
DELETE FROM sistem_parametresi WHERE kod IN ('kapasite_ds', 'kapasite_tu', 'kapasite_saha');
