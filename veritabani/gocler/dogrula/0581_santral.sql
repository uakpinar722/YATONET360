SELECT count(*) = 2 AS tamam, 'santral tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('santral_cagri', 'santral_dahili');
