-- NBT-K1 (0667) doğrulaması: koordinatör makamı ve yükselme son zamanı sütunları yerindedir.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'kurtarma_operasyonu' AND column_name IN ('koordinator_makam', 'koordinator_son_zaman')) = 2 AS tamam,
  'NBT-K1: mesai dışı kurtarma koordinatör onayı GMY''ye çıkar' AS ad;
