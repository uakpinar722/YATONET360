-- 0579 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'mobil_anlik_bildirim';
DROP TABLE mobil_anlik_bildirim;
