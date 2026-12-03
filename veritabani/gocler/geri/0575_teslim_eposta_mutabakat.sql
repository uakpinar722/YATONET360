-- 0575 geri dönüş
DROP TABLE aylik_mutabakat;
ALTER TABLE teslim_kaydi DROP COLUMN kurumsal_eposta_ref;
ALTER TABLE teslim_kaydi DROP CONSTRAINT teslim_kaydi_alici_turu_check;
ALTER TABLE teslim_kaydi ADD CONSTRAINT teslim_kaydi_alici_turu_check CHECK (alici_turu IN ('Yat Sahibi', 'Yetkili Temsilci', 'Marina veya Tersane'));
