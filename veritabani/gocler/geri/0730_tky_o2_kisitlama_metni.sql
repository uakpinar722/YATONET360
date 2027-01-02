-- 0730 geri dönüş: TKY-Ö2 ile yazılan ONY-11 sürümleri Yerine Geçti yapılır, her dilde ondan önceki en son sürüm yeniden yürürlüğe girer (kayıt silinmez).
WITH yeni AS (
  UPDATE sablon_metni SET durum = 'Yerine Geçti' WHERE kod = 'ONY-11' AND durum = 'Yürürlükte' AND degisiklik_gerekcesi LIKE 'TKY-Ö2:%' RETURNING dil
)
UPDATE sablon_metni m SET durum = 'Yürürlükte'
WHERE m.kod = 'ONY-11' AND m.dil IN (SELECT dil FROM yeni)
  AND m.surum = (SELECT max(x.surum) FROM sablon_metni x WHERE x.kod = 'ONY-11' AND x.dil = m.dil AND coalesce(x.degisiklik_gerekcesi, '') NOT LIKE 'TKY-Ö2:%');
