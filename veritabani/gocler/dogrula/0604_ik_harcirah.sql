SELECT EXISTS (SELECT 1 FROM ik_parametresi WHERE kod = 'harcirah_gunluk_eur' AND deger > 0) AS tamam, 'Yurt dışı günlük harcırah tanımlı' AS ad;
