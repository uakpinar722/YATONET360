-- 0591 geri dönüş
ALTER TABLE dosya_butcesi DROP CONSTRAINT dosya_butcesi_sapma_nedeni, DROP COLUMN sapma_nedeni_turu, DROP COLUMN sapma_nedeni, DROP COLUMN sapma_nedeni_giren_ref;
