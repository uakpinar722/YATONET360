-- YMM-K2 (0664) doğrulaması: katalogda doğrulama sütunu göç işaretiyle yerindedir ve kaynak adresi sütunu vardır.
SELECT coalesce(col_description('yat_marka_model'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'yat_marka_model'::regclass AND attname = 'dogrulama' AND NOT attisdropped)), '') LIKE '%0664%'
   AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'yat_marka_model'::regclass AND attname = 'kaynak_url' AND NOT attisdropped) AS tamam,
  'YMM-K2: marka ve model kataloğunda kaynakla doğrulama' AS ad;
