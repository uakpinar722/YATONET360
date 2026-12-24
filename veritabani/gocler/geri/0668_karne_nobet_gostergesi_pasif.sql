-- 0668 geri dönüş: karne_gocu_0668'deki ağırlık ve etkinlik yazılır; saklama tablosu ve aktif sütunu kaldırılır.
UPDATE karne_gosterge g SET agirlik = s.agirlik FROM karne_gocu_0668 s WHERE s.kimlik = g.kimlik;
DROP TABLE karne_gocu_0668;
ALTER TABLE karne_gosterge DROP COLUMN IF EXISTS aktif;
