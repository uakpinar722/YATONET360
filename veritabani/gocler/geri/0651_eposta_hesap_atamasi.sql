-- 0651 geri dönüş.
DROP TABLE IF EXISTS eposta_hesap_atamasi;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'eposta_hesap_atamasi';
