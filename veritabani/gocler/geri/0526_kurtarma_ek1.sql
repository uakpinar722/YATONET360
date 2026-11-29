-- 0526 geri dönüş: kurtarma Ek-1 iş emri kaldırılır.
DELETE FROM durum_sozlugu WHERE kayit_turu = 'kurtarma_ek1';
DROP TABLE kurtarma_ek1;
