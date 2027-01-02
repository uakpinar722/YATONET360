-- 0729 geri dönüş: TKY-Ö1 ile yazılan ONY-11 (tr) sürümü Yerine Geçti yapılır, ondan önceki en son sürüm yeniden yürürlüğe girer (kayıt silinmez).
WITH yeni AS (
  UPDATE sablon_metni SET durum = 'Yerine Geçti' WHERE kod = 'ONY-11' AND dil = 'tr' AND durum = 'Yürürlükte' AND degisiklik_gerekcesi LIKE 'TKY-Ö1:%' RETURNING surum
)
UPDATE sablon_metni m SET durum = 'Yürürlükte'
WHERE EXISTS (SELECT 1 FROM yeni) AND m.kod = 'ONY-11' AND m.dil = 'tr'
  AND m.surum = (SELECT max(x.surum) FROM sablon_metni x WHERE x.kod = 'ONY-11' AND x.dil = 'tr' AND coalesce(x.degisiklik_gerekcesi, '') NOT LIKE 'TKY-Ö1:%');
