-- 0562 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'gelen_eposta';
DROP TABLE gelen_eposta;
DROP TABLE eposta_kutusu;
