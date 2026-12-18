-- CEO 18.12.2026: varlık türüne "Demirbaş ve Cihaz" (ör. dizüstü bilgisayar) ve "Diğer" eklendi; Diğer seçilince ne olduğu yazılır.
ALTER TABLE varlik DROP CONSTRAINT IF EXISTS varlik_tur_check;
ALTER TABLE varlik ADD CONSTRAINT varlik_tur_check CHECK (tur IN ('Demirbaş', 'Cihaz', 'Demirbaş ve Cihaz', 'Diğer'));
ALTER TABLE varlik ADD COLUMN tur_aciklama text CHECK (tur <> 'Diğer' OR length(trim(tur_aciklama)) > 0);
