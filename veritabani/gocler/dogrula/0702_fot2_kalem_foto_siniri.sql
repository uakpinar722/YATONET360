-- FOT-2 (0702) doğrulaması: kalem başına fotoğraf sınırı parametresi yerindedir.
SELECT EXISTS (SELECT 1 FROM sistem_parametresi WHERE kod = 'foto_kalem_siniri') AS tamam, 'FOT-2: kalem başına fotoğraf sınırı parametresi' AS ad;
