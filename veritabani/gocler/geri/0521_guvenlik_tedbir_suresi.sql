-- 0521 geri dönüş: tedbir süresi kaldırılır.
DROP INDEX guvenlik_tedbiri_adres;
ALTER TABLE guvenlik_tedbiri DROP COLUMN bitis;
