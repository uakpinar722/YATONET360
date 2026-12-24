-- NKT-K1 A (0672) doğrulaması: nakit tahmini süresi parametresi sınırlar içindedir.
SELECT EXISTS (SELECT 1 FROM sistem_parametresi WHERE kod = 'nakit_tahmin_hafta' AND deger BETWEEN 4 AND 52) AS tamam, 'NKT-K1 A: nakit tahmini süresi parametresi' AS ad;
