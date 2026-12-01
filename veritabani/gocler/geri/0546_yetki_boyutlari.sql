-- 0546 geri dönüş
ALTER TABLE rol_izni DROP CONSTRAINT rol_izni_tanimli;
ALTER TABLE rol_izni DROP COLUMN bolgeler, DROP COLUMN dosya_durumlari, DROP COLUMN gecerlilik_bitis;
DROP TABLE izin_tanimi;
