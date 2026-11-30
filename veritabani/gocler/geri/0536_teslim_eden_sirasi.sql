-- 0536 geri dönüş: teslim eden rolü ve başlatan alanları kaldırılır.
ALTER TABLE teslim_kaydi DROP COLUMN teslim_eden_rolu, DROP COLUMN baslatan_ref;
