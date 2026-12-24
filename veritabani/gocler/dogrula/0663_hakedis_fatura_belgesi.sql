-- DNT-23 (0663) doğrulaması: hakedişte fatura PDF bağı sütunu göç işaretiyle yerindedir.
SELECT coalesce(col_description('hakedis'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'hakedis'::regclass AND attname = 'firma_fatura_belge_ref' AND NOT attisdropped)), '') LIKE '%0663%' AS tamam,
  'DNT-23: hakedişte firma fatura PDF bağı' AS ad;
