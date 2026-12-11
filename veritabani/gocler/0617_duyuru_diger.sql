-- CEO 11.12.2026: duyuru türüne 'Diğer' eklendi; Diğer seçilince elle yazılan tür açıklaması zorunludur.
ALTER TABLE duyuru ADD COLUMN tur_aciklamasi text;
ALTER TABLE duyuru DROP CONSTRAINT IF EXISTS duyuru_tur_check;
ALTER TABLE duyuru ADD CONSTRAINT duyuru_tur_check CHECK (tur IN ('Genel', 'Özel Gün', 'Diğer'));
ALTER TABLE duyuru ADD CONSTRAINT duyuru_diger_aciklama CHECK (tur <> 'Diğer' OR length(trim(coalesce(tur_aciklamasi, ''))) >= 3);
