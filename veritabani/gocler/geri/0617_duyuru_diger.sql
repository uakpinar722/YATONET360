-- 0617 geri dönüş (Diğer türünde duyuru varsa önce Genel'e çekilir).
UPDATE duyuru SET tur = 'Genel' WHERE tur = 'Diğer';
ALTER TABLE duyuru DROP CONSTRAINT IF EXISTS duyuru_diger_aciklama;
ALTER TABLE duyuru DROP CONSTRAINT IF EXISTS duyuru_tur_check;
ALTER TABLE duyuru ADD CONSTRAINT duyuru_tur_check CHECK (tur IN ('Genel', 'Özel Gün'));
ALTER TABLE duyuru DROP COLUMN IF EXISTS tur_aciklamasi;
