-- DNT-19a (0661) doğrulaması: ikinci onay sütununun açıklaması Ticari İşler Direktörü ikinci onayını anlatır.
SELECT coalesce(col_description('erisim_talebi'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'erisim_talebi'::regclass AND attname = 'ikinci_onay_veren')), '') LIKE '%0661%' AS tamam,
  'DNT-19a: erişim talebinde Ticari İşler Direktörü ikinci onayı' AS ad;
