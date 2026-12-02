SELECT count(*) = 2 AS tamam, 'yeni tablolarda değişiklik izi' AS ad FROM pg_trigger WHERE tgname IN ('harita_katmani_iz', 'yz_oneri_duzeltme_iz');
