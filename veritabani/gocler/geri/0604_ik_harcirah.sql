-- 0604 geri dönüş: varsayılan harcırah kaldırılır (girilmiş değer korunur).
DELETE FROM ik_parametresi WHERE kod = 'harcirah_gunluk_eur' AND giren_ref IS NULL;
ALTER TABLE ik_parametresi ALTER COLUMN giren_ref SET NOT NULL;
