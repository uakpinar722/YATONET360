-- 0645 geri dönüş.
ALTER TABLE varlik DROP COLUMN IF EXISTS tur_aciklama;
ALTER TABLE varlik DROP CONSTRAINT IF EXISTS varlik_tur_check;
ALTER TABLE varlik ADD CONSTRAINT varlik_tur_check CHECK (tur IN ('Demirbaş', 'Cihaz'));
