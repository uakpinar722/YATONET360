-- 0632 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'deneme_sorunu';
DROP TABLE deneme_sorunu;
DROP SEQUENCE deneme_sorunu_no;
