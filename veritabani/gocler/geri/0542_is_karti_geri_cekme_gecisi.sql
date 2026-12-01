-- 0542 geri dönüş
UPDATE durum_sozlugu SET izinli_gecisler = array_remove(izinli_gecisler, 'Geri Çekildi') WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor';
