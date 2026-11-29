-- 0534 geri dönüş: teklif esası alanları kaldırılır.
ALTER TABLE fiyat_teklifi DROP COLUMN esas_is_emri_ref, DROP COLUMN esas_firma_raporu_ref, DROP COLUMN esas_teknik_rapor_ref;
