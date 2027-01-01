-- YNT-3 (0712) doğrulaması: dosyada Onarım Yöntem Raporu işareti vardır, varsayılanı false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya' AND column_name = 'yontem_raporu_gerekli' AND column_default = 'false') AS tamam, 'YNT-3: dosya.yontem_raporu_gerekli' AS ad;
