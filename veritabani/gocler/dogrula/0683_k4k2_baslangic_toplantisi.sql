-- K4-K2 (0683) doğrulaması: TPL-07 toplantı kataloğunda "her mobilizasyonda" diye yazılmaz.
SELECT NOT EXISTS (SELECT 1 FROM toplanti_katalogu WHERE kod = 'TPL-07' AND siklik LIKE 'Her mobilizasyonda%') AS tamam,
  'K4-K2: başlangıç toplantısı yalnız gerekli olması durumunda' AS ad;
