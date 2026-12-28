-- 0683 geri dönüş: TPL-07 sıklık metni önceki haline döner.
UPDATE toplanti_katalogu SET siklik = 'Her mobilizasyonda; basit işte kısa form' WHERE kod = 'TPL-07' AND siklik = 'Yalnız gerekli olması durumunda; basit işte kısa form';
