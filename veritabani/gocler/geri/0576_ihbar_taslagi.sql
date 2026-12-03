-- 0576 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'ihbar_taslagi';
DROP TABLE ihbar_taslagi;
DROP TABLE eposta_sablon_kurali;
