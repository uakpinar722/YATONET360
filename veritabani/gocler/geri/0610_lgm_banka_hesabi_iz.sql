-- 0610 geri dönüş.
DROP TRIGGER IF EXISTS lgm_banka_hesabi_iz ON lgm_banka_hesabi;
ALTER TABLE lgm_banka_hesabi DROP COLUMN IF EXISTS bilgi_sinifi;
