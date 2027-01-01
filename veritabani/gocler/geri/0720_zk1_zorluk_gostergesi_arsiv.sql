-- 0720 geri dönüş: karne_gocu_0720'deki ağırlık ve etkinlik yazılır, arşiv tarihi boşalır; saklama tablosu ve arsiv_tarihi sütunu kaldırılır.
-- Ders metni geri alınmaz (0712 deseni); program eski sürümüne dönse de metin doğru kalır.
UPDATE karne_gosterge g SET agirlik = s.agirlik, aktif = s.aktif FROM karne_gocu_0720 s WHERE s.kimlik = g.kimlik;
DROP TABLE IF EXISTS karne_gocu_0720;
ALTER TABLE karne_gosterge DROP COLUMN IF EXISTS arsiv_tarihi;
