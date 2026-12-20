SELECT to_regclass('ortak_karar') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kontrol_noktasi' AND column_name = 'onay_turu')
  AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'uygunsuzluk' AND column_name = 'ortak_karar_turu')
  AND NOT EXISTS (SELECT 1 FROM kontrol_noktasi WHERE onaya_gonderme_zamani IS NOT NULL AND serbest_birakma_zamani IS NULL AND onay_turu = 0) AS tamam,
  'EKS-8: ortak karar kaydı (KLT-1)' AS ad;
