-- K9C-K1 (0658) doğrulaması: açık Kalite Uzmanı Ataması kartı Kalite Uzmanında kalmaz; göç işareti yerindedir.
SELECT coalesce(col_description('is_karti'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'is_karti'::regclass AND attname = 'sahip_rol_ref')), '') LIKE '%0658%'
   AND NOT EXISTS (SELECT 1 FROM is_karti k JOIN rol r ON r.kimlik = k.sahip_rol_ref WHERE k.tur = 'Kalite Uzmanı Ataması' AND k.durum IN ('Bekliyor', 'İade Edildi') AND r.rol_adi = 'Kalite Uzmanı') AS tamam,
  'K9C-K1 (YG-1687): Kalite Uzmanı Ataması görevi Hukuk, Risk ve Uyum Direktöründe' AS ad;
