-- 0533 geri dönüş: kamera çekimi alanları ve kilidi kaldırılır.
DROP TRIGGER belge_cekim_kilidi ON belge_surum;
DROP FUNCTION belge_cekim_kilidi();
ALTER TABLE belge_surum DROP COLUMN kamera_cekimi, DROP COLUMN cekim_zamani, DROP COLUMN cekim_enlem, DROP COLUMN cekim_boylam;
