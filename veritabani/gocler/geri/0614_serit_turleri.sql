-- 0614 geri dönüş (yeni türde kayıt varsa önce Diğer'e çekilir).
UPDATE duyuru_seridi SET tur = 'Diğer' WHERE tur NOT IN ('Olağanüstü Olay', 'Bayram', 'Planlı Bakım', 'Diğer');
ALTER TABLE duyuru_seridi DROP CONSTRAINT IF EXISTS duyuru_seridi_tur_check;
ALTER TABLE duyuru_seridi ADD CONSTRAINT duyuru_seridi_tur_check CHECK (tur IN ('Olağanüstü Olay', 'Bayram', 'Planlı Bakım', 'Diğer'));
