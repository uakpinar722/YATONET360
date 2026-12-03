-- 0565 geri dönüş
ALTER TABLE sosyal_medya_kaydi DROP CONSTRAINT sosyal_medya_kaydi_kaynak_check;
ALTER TABLE sosyal_medya_kaydi ADD CONSTRAINT sosyal_medya_kaydi_kaynak_check CHECK (kaynak IN ('Personel Bildirimi', 'Haftalık Tarama'));
DROP TABLE numara_dogrulama;
ALTER TABLE dosya_tarafi DROP COLUMN iletisim_dogrulama_zamani;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'paydas_kaydi';
DROP TABLE paydas_kaydi;
DROP SEQUENCE paydas_no;
