-- FOT-2 (CEO onaylı; 31.12.2026 ekran isteği): yönlendirmeli fotoğrafta bir çekim kalemine aynı aşamada birden çok fotoğraf eklenir.
-- Kalem başına en çok fotoğraf sayısı sistem parametresidir (varsayılan 10). Parametre yoksa program 10 kabul eder.
INSERT INTO sistem_parametresi (kod, deger, aciklama) VALUES
  ('foto_kalem_siniri', 10, 'Yönlendirmeli fotoğrafta bir çekim kalemine bir aşamada eklenebilecek en çok fotoğraf sayısı')
ON CONFLICT (kod) DO NOTHING;
