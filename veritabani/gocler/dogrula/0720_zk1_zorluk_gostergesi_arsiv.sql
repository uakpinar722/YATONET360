-- ZK-1 (0720) doğrulaması: Teknik Müdür karnesinde etkin "Zorluk katsayısı disiplini" yoktur; pasif satırın arşiv tarihi doludur; saklama tablosu yerindedir.
SELECT to_regclass('karne_gocu_0720') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE aktif AND gosterge = 'Zorluk katsayısı disiplini' AND rol_adi = 'Teknik Müdür')
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE NOT aktif AND gosterge = 'Zorluk katsayısı disiplini' AND arsiv_tarihi IS NULL) AS tamam,
  'ZK-1: zorluk katsayısı disiplini göstergesi arşivde' AS ad;
