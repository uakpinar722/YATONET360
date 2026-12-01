-- 0550 geri dönüş
ALTER TABLE tahsilat DROP COLUMN odenen_tl, DROP COLUMN odeme_kuru, DROP COLUMN odeme_kur_tarihi, DROP COLUMN fark_eur;
DROP TABLE faturasiz_is_bildirimi;
ALTER TABLE tedarik_siparisi DROP COLUMN musteriye_yansitilmaz, DROP COLUMN yansitmama_gerekcesi, DROP COLUMN yansitmama_karar_ref, DROP COLUMN yansitmama_zamani;
ALTER TABLE is_emri DROP COLUMN teknik_kabul_zamani;
