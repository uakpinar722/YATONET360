-- 0571 geri dönüş
ALTER TABLE gorusme_ses_kaydi DROP COLUMN kayit_durdurma_zamani, DROP COLUMN durduran_ref;
DROP TRIGGER dosya_tarafi_numara_dogrulama ON dosya_tarafi;
DROP FUNCTION dosya_tarafi_numara_dogrulama();
DELETE FROM durum_sozlugu WHERE kayit_turu = 'whatsapp_sablonu';
DROP TABLE whatsapp_sablonu;
DROP INDEX gonderim_saglayici;
ALTER TABLE gonderim DROP COLUMN saglayici_kimligi, DROP COLUMN teslim_durumu, DROP COLUMN teslim_zamani, DROP COLUMN okunma_zamani, DROP COLUMN teslim_hatasi;
