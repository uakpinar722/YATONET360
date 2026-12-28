-- 0687 geri dönüş: alt banda taşıma işareti sütunu kaldırılır (satış tutarları olduğu gibi kalır).
ALTER TABLE fiyat_teklifi_kalemi DROP COLUMN IF EXISTS alt_banda_tasindi;
