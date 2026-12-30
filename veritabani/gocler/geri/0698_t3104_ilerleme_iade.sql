-- 0698 geri dönüş: ilerleme iade sütunları kaldırılır; iade edilmiş kayıtlar yeniden doğrulama bekler.
ALTER TABLE is_emri_ilerleme DROP COLUMN IF EXISTS iade_zamani, DROP COLUMN IF EXISTS iade_eden_ref, DROP COLUMN IF EXISTS iade_gerekcesi;
