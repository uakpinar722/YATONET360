-- YG-431: kartela teklifinin esası olan katalog (keşif) iş emri, firma teknik servis raporu ve LGM teknik raporu teklifte kayıtlıdır.
ALTER TABLE fiyat_teklifi ADD COLUMN esas_is_emri_ref uuid REFERENCES is_emri (kimlik), ADD COLUMN esas_firma_raporu_ref uuid REFERENCES firma_teknik_raporu (kimlik), ADD COLUMN esas_teknik_rapor_ref uuid REFERENCES teknik_rapor (kimlik);
