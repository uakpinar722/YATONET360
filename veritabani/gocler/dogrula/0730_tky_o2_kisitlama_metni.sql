-- K41 (0730) doğrulaması: ONY-11 için her dilde en çok bir yürürlükte sürüm vardır; metin kütüphanesi yüklüyse yürürlükteki sürüm TKY-Ö2 sürümüdür
-- (uygulama içinden düzenlenmiş metin hariç) ve başlığında ya da metninde "takyidat/encumbrance" yoktur. Boş kurulumda ONY-11 satırı hiç olmayabilir.
SELECT NOT EXISTS (SELECT 1 FROM sablon_metni WHERE kod = 'ONY-11' AND durum = 'Yürürlükte' GROUP BY dil HAVING count(*) > 1)
  AND NOT EXISTS (SELECT 1 FROM sablon_metni WHERE kod = 'ONY-11' AND dil IN ('tr', 'en') AND durum = 'Yürürlükte' AND hazirlayan_ref IS NULL
    AND (coalesce(degisiklik_gerekcesi, '') NOT LIKE 'TKY-Ö2:%' OR metin ILIKE '%takyidat%' OR baslik ILIKE '%takyidat%' OR metin ILIKE '%encumbrance%' OR baslik ILIKE '%encumbrance%')) AS tamam,
  'K41: TKY-Ö2 ONY-11 sade metin' AS ad;
