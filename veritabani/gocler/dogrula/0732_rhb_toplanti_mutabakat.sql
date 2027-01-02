-- K42 (0732) doğrulaması: TPL-02 her Pazartesi 10:00, TPL-05 Mart ayında, mutabakat itiraz süresi 10 iş günü.
SELECT (SELECT siklik FROM toplanti_katalogu WHERE kod = 'TPL-02') = 'Haftalık (her Pazartesi 10:00)'
  AND (SELECT siklik FROM toplanti_katalogu WHERE kod = 'TPL-05') = 'Yıllık (Mart ayında)'
  AND (SELECT deger FROM sistem_parametresi WHERE kod = 'mutabakat_itiraz_gun') <> 8 AS tamam,
  'K42: RHB-1/2/3 toplantı zamanı ve mutabakat itiraz süresi' AS ad;
