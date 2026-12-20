-- 0650 geri dönüş.
DROP TABLE IF EXISTS brans_yetkinlik_onerisi;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'brans_yetkinlik_onerisi';
