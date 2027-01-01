-- 0712 geri dönüş: işaret sütunu kaldırılır (YNT-1 branş kuralı programın eski sürümüyle döner).
ALTER TABLE dosya DROP COLUMN IF EXISTS yontem_raporu_gerekli;
