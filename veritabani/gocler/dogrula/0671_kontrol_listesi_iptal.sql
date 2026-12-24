-- S7 (0671) doğrulaması: kontrol listesi İptal durumunu, iptal gerekçesi sütununu ve sözlük tanımını taşır.
SELECT pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'kontrol_listesi_kaydi_statu_check')) LIKE '%İptal%' AS tamam, 'S7: kontrol listesi İptal durumu' AS ad;
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kontrol_listesi_kaydi' AND column_name = 'iptal_gerekcesi') AS tamam, 'S7: iptal gerekçesi sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM durum_sozlugu WHERE kayit_turu = 'kontrol_listesi_kaydi' AND durum = 'İptal') AS tamam, 'S7: durum sözlüğü İptal' AS ad;
