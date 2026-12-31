-- SDL-M4 (0707) doğrulaması: tedarik siparişi tek kademe eşiği yerindedir.
SELECT EXISTS (SELECT 1 FROM sistem_parametresi WHERE kod = 'tedarik_siparisi_tek_kademe_esik_eur') AS tamam, 'SDL-M4: tedarik_siparisi_tek_kademe_esik_eur' AS ad;
