SELECT count(*) = 0 AS tamam, 'tanımsız rol izni' AS ad FROM rol_izni z WHERE NOT EXISTS (SELECT 1 FROM izin_tanimi t WHERE t.izin = z.izin);
SELECT count(DISTINCT hak_turu) >= 5 AS tamam, 'hak türleri' AS ad FROM izin_tanimi;
