SELECT count(*) = 1 AS tamam, 'şablon adı denetimi' AS ad FROM pg_constraint WHERE conname = 'whatsapp_sablonu_meta_adi_check' AND pg_get_constraintdef(oid) LIKE '%length%';
