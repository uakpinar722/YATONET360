SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rol_devri_neden_check' AND conrelid = 'rol_devri'::regclass AND pg_get_constraintdef(oid) LIKE '%İkiz Planı Dışı%') AS tamam,
  'İKZ-2 uyumu: rol devri nedeni İkiz Planı Dışı' AS ad;
