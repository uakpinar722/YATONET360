SELECT 'Geri Çekildi' = ANY (izinli_gecisler) AS tamam, 'iş kartı Bekliyor → Geri Çekildi izinli' AS ad FROM durum_sozlugu WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor';
