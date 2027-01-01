-- 0722 geri dönüş: karne_gocu_0722'deki ağırlık ve etkinlik yazılır, arşiv tarihi boşalır; saklama tablosu kaldırılır (arsiv_tarihi sütunu 0720'nindir, kalır).
-- Ders metni geri alınmaz (0712 deseni).
UPDATE karne_gosterge g SET agirlik = s.agirlik, aktif = s.aktif, arsiv_tarihi = NULL FROM karne_gocu_0722 s WHERE s.kimlik = g.kimlik;
DROP TABLE IF EXISTS karne_gocu_0722;
