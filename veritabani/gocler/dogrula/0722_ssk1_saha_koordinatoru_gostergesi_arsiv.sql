-- SSK-1 (0722) doğrulaması: Teknik Müdür karnesinde etkin Saha Koordinatörü zorunlu atama göstergesi yoktur; pasif satırın arşiv tarihi doludur.
SELECT to_regclass('karne_gocu_0722') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE aktif AND gosterge IN ('Saha Koordinatörü zorunlu atama uyumu', 'Saha Sorumlusu zorunlu atama uyumu'))
   AND NOT EXISTS (SELECT 1 FROM karne_gosterge WHERE NOT aktif AND gosterge IN ('Saha Koordinatörü zorunlu atama uyumu', 'Saha Sorumlusu zorunlu atama uyumu') AND arsiv_tarihi IS NULL) AS tamam,
  'SSK-1: Saha Koordinatörü zorunlu atama göstergesi arşivde' AS ad;
