-- 0715 geri dönüş: üç işçilik kalemi teklifte kullanılmadıysa kaldırılır; eş anlamlı kaldırılır. Kaynak dosyadaki satırlar ayrıca geri alınmalıdır.
DELETE FROM kartela_kalemi k WHERE k.surum = '2026.2' AND k.kod IN ('AKU-01.02.01-02', 'AKU-01.02.02-02', 'TAHRIK-01.03.01-03')
  AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi_kalemi x WHERE x.kartela_kodu = k.kod);
DELETE FROM islem_es_anlami WHERE terim = 'yatak' AND karsilik = 'yatağı';
