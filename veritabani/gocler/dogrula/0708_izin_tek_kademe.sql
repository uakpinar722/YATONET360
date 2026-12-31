-- SDL-M7 (0708) doğrulaması: izin tek kademe eşiği yerindedir.
SELECT EXISTS (SELECT 1 FROM sistem_parametresi WHERE kod = 'izin_tek_kademe_gun') AS tamam, 'SDL-M7: izin_tek_kademe_gun' AS ad;
