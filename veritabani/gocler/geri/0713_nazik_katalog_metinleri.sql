-- 0713 geri dönüş: SDE-5 sürümleri kaldırılmaz (metin geçmişi korunur); önceki sürüm yeniden yürürlüğe alınır, SDE-5 sürümü "Yerine Geçti" olur.
UPDATE sablon_metni m SET durum = 'Yürürlükte' WHERE m.kod IN ('FR-KLT-017-1', 'BLD-98', 'BLD-110') AND m.dil = 'tr' AND m.durum = 'Yerine Geçti'
  AND EXISTS (SELECT 1 FROM sablon_metni y WHERE y.kod = m.kod AND y.dil = m.dil AND y.surum > m.surum AND y.onay_dayanagi = 'CEO kararı (106) SDE-5, 01.01.2027')
  AND NOT EXISTS (SELECT 1 FROM sablon_metni z WHERE z.kod = m.kod AND z.dil = m.dil AND z.surum > m.surum AND z.onay_dayanagi IS DISTINCT FROM 'CEO kararı (106) SDE-5, 01.01.2027');
UPDATE sablon_metni SET durum = 'Yerine Geçti' WHERE onay_dayanagi = 'CEO kararı (106) SDE-5, 01.01.2027';
