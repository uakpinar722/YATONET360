SELECT count(*) = 6 AS tamam, 'brans_yetkinligi saha doğrulama sütunları' AS ad FROM information_schema.columns WHERE table_name = 'brans_yetkinligi' AND column_name LIKE 'saha_dogrula%';
SELECT count(*) = 3 AS tamam, 'saha doğrulama durumları sözlükte' AS ad FROM durum_sozlugu WHERE kayit_turu = 'brans_yetkinligi' AND durum IN ('Bekliyor', 'Uygun Bulundu', 'Uygun Değil');
