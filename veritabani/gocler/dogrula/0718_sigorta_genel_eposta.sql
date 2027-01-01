-- K32 (0718) doğrulaması: sigorta şirketi kaydında kurumsal e-posta sütunu (kişisel veri değildir, sütun adı kişisel veri süzgecine girmez) vardır ve açıklaması K32'yi taşır.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sigorta_sirketi' AND column_name = 'kurumsal_posta')
   AND coalesce(col_description('sigorta_sirketi'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'sigorta_sirketi'::regclass AND attname = 'kurumsal_posta')), '') LIKE '%K32 (0718)%' AS tamam, 'K32: sigorta_sirketi.kurumsal_posta' AS ad;
