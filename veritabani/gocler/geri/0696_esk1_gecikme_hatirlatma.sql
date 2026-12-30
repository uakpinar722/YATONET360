-- 0696 geri dönüş: hatırlatma sütunları kaldırılır; Sorumluya Hatırlat düğmesi kullanılamaz, işlem izindeki kayıtlar kalır.
ALTER TABLE is_karti DROP COLUMN IF EXISTS hatirlatan_rol, DROP COLUMN IF EXISTS hatirlatma_zamani;
