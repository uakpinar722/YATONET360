-- 0723 geri dönüş: ilk kullanım turu işareti kaldırılır (tur yalnız tarayıcıdaki kayda göre gösterilir).
ALTER TABLE kullanici_hesabi DROP COLUMN IF EXISTS ilk_tur_bitti;
