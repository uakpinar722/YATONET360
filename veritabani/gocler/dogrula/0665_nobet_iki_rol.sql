-- NBT-1 (0665) doğrulaması: aktif sütunu göç işaretiyle yerindedir ve kaldırılan katmanda aktif vardiya kalmamıştır.
SELECT coalesce(col_description('nobet_vardiyasi'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'nobet_vardiyasi'::regclass AND attname = 'aktif' AND NOT attisdropped)), '') LIKE '%0665%'
   AND NOT EXISTS (SELECT 1 FROM nobet_vardiyasi WHERE aktif AND katman NOT IN ('Dosya Sorumlusu', 'Teknik Uzman', 'BT')) AS tamam,
  'NBT-1: nöbette yalnız Dosya Sorumlusu ve Teknik Uzman' AS ad;
