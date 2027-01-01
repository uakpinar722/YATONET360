-- KRT-3 (0715) doğrulaması: kurulu sistemde üç işçilik kalemi doğru maliyetle vardır; eş anlamlı kayıtlıdır.
SELECT (NOT EXISTS (SELECT 1 FROM kartela_surumu WHERE surum = '2026.2')
    OR (SELECT count(*) FROM kartela_kalemi WHERE surum = '2026.2' AND ((kod = 'AKU-01.02.01-02' AND maliyet_eur = 75) OR (kod = 'AKU-01.02.02-02' AND maliyet_eur = 95) OR (kod = 'TAHRIK-01.03.01-03' AND maliyet_eur = 180))) = 3)
  AND EXISTS (SELECT 1 FROM islem_es_anlami WHERE terim = 'yatak' AND karsilik = 'yatağı') AS tamam, 'KRT-3: kartela işçilik kalemleri' AS ad;
