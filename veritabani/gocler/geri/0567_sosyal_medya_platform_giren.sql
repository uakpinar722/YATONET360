-- 0567 geri dönüş
ALTER TABLE sosyal_medya_kaydi DROP CONSTRAINT sosyal_medya_kaydi_giren_check;
ALTER TABLE sosyal_medya_kaydi ALTER COLUMN giren_ref SET NOT NULL;
