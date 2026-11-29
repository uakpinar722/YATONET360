-- 0528 geri dönüş: durum sözlüğü öneri kaydı kaldırılır.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'durum_sozlugu_onerisi';
DROP TABLE durum_sozlugu_onerisi;
