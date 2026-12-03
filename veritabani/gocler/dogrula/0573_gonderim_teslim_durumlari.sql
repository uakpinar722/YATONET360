SELECT count(*) = 3 AS tamam, 'gönderim teslim durumları sözlükte' AS ad FROM durum_sozlugu WHERE kayit_turu = 'gonderim' AND durum IN ('Teslim Edildi', 'Okundu', 'Başarısız');
