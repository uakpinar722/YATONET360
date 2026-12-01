SELECT to_regclass('acil_saglayici_kaydi') IS NOT NULL AS tamam, 'sağlayıcı acil sonuç tablosu' AS ad;
SELECT count(*) = 1 AS tamam, 'değişiklik izi tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'acil_saglayici_kaydi_iz';
