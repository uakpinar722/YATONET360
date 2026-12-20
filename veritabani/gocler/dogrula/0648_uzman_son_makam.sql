SELECT coalesce(col_description('is_karti'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'is_karti'::regclass AND attname = 'zincir')), '') LIKE '%EKS6-T1%' AND NOT EXISTS (SELECT 1 FROM is_karti k JOIN rol u ON u.kimlik = k.zincir[k.kademe + 1]
  WHERE k.kategori = 'onay' AND k.durum = 'Bekliyor' AND k.kademe = cardinality(k.zincir) - 1 AND u.kademe = 'Uzman'
    AND NOT EXISTS (SELECT 1 FROM rol m WHERE m.rol_sahibi_birim = u.rol_sahibi_birim AND m.kademe IN ('Müdür', 'Direktör') AND m.kimlik = ANY (k.zincir))) AS tamam,
  'EKS6-T1: son makamı uzman olan açık onay kartı kalmadı' AS ad;
