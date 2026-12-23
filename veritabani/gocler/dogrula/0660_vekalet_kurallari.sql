-- 0660 doğrulaması: VKL-K1 Kalite süreci işareti yerinde, varsayılanı false.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ic_denetim' AND column_name = 'kalite_sureci' AND is_nullable = 'NO' AND column_default = 'false')
   AND coalesce(col_description('ic_denetim'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'ic_denetim'::regclass AND attname = 'kalite_sureci')), '') LIKE '%0660%' AS tamam,
  'VKL-K1: iç denetimde Kalite süreci işareti' AS ad;
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'erisim_talebi' AND column_name IN ('ikinci_onay_isteyen', 'ikinci_onay_veren', 'ikinci_onay_zamani')) = 3
   AND pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'erisim_talebi_talep_asamasi_check')) LIKE '%İkinci Onay%' AS tamam,
  'DNT-17: erişim talebinde Genel Müdür Yardımcısı ikinci onayı' AS ad;
