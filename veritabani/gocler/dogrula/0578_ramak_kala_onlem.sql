SELECT count(*) = 5 AS tamam, 'ramak kala önlem alanları' AS ad FROM information_schema.columns WHERE table_name = 'ramak_kala' AND column_name LIKE 'onlem%';
