-- 0673 geri dönüş: keşif paketi tablosu ve durum sözlüğü satırları kaldırılır; paketle oluşmuş rapor, cetvel, firma teklifi ve LGM teklifi kayıtları yerinde kalır.
DROP TABLE IF EXISTS kesif_paketi;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'kesif_paketi';
