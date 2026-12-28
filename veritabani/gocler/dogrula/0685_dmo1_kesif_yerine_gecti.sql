-- DMO-1 (0685) doğrulaması: keşif durum listesi "Yerine Geçti" durumunu kabul eder.
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'kesif'::regclass AND conname = 'kesif_durum_check' AND pg_get_constraintdef(oid) LIKE '%Yerine Geçti%') AS tamam,
  'DMO-1: keşif planı Yerine Geçti ile kapanabilir' AS ad;
