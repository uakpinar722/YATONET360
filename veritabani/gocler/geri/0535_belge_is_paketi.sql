-- 0535 geri dönüş: belge iş emri ve üreten kuruluş alanları kaldırılır.
DROP INDEX belge_is_emri;
ALTER TABLE belge DROP COLUMN is_emri_ref, DROP COLUMN ureten_kurulus_ref;
