-- 0529 geri dönüş: API sürüm takvimi ve entegrasyon anahtarları kaldırılır.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'entegrasyon_anahtari';
DROP TABLE entegrasyon_anahtari;
DROP TABLE api_surumu;
