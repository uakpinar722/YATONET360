-- 0667 geri dönüş: koordinatör makamı ve yükselme son zamanı sütunları kaldırılır.
ALTER TABLE kurtarma_operasyonu DROP COLUMN IF EXISTS koordinator_son_zaman;
ALTER TABLE kurtarma_operasyonu DROP COLUMN IF EXISTS koordinator_makam;
