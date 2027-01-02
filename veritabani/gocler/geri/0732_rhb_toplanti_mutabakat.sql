-- 0732 geri dönüş: toplantı sıklık metinleri ve mutabakat itiraz süresi önceki haline döner (kayıt silinmez).
UPDATE toplanti_katalogu SET siklik = 'Haftalık' WHERE kod = 'TPL-02' AND siklik = 'Haftalık (her Pazartesi 10:00)';
UPDATE toplanti_katalogu SET siklik = 'Yıllık' WHERE kod = 'TPL-05' AND siklik = 'Yıllık (Mart ayında)';
UPDATE sistem_parametresi SET deger = 8, aciklama = 'Sigorta mutabakat raporu itiraz süresi' WHERE kod = 'mutabakat_itiraz_gun' AND deger = 10;
