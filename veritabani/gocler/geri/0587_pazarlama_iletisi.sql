-- 0587 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'pazarlama_iletisi';
DROP TABLE pazarlama_gonderimi;
DROP TABLE pazarlama_iletisi;
