-- FKL4-K2 (0687) doğrulaması: teklif kaleminde alt banda taşıma işareti sütunu vardır.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'fiyat_teklifi_kalemi' AND column_name = 'alt_banda_tasindi') AS tamam,
  'FKL4-K2: alt banda taşıma işareti' AS ad;
