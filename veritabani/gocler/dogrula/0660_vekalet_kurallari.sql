-- 0660 doğrulaması: VKL-K1 Kalite süreci işareti yerinde, varsayılanı false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ic_denetim' AND column_name = 'kalite_sureci' AND is_nullable = 'NO' AND column_default = 'false')
   AND coalesce(col_description('ic_denetim'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'ic_denetim'::regclass AND attname = 'kalite_sureci')), '') LIKE '%0660%' AS tamam,
  'VKL-K1: iç denetimde Kalite süreci işareti' AS ad;
