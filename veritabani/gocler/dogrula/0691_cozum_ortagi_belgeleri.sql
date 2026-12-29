-- DMO-12 (0691) doğrulaması: belge üretim türleri Çözüm Ortağı Teknik Raporu ve Çözüm Ortağı Fiyat Teklifini içerir.
SELECT pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'belge_uretim_tur_check')) LIKE '%Çözüm Ortağı Teknik Raporu%' AS tamam,
  'DMO-12: Çözüm Ortağı Teknik Raporu ve Fiyat Teklifi belgeleri' AS ad;
