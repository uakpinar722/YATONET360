-- DMO-1 (28.12.2026): yurt içi dosyada keşfi çözüm ortağı keşif iş emriyle yapar; keşif iş emri yokken açılmış LGM keşif planı kurulum eşitlemesinde
-- silinmeden "Yerine Geçti" durumuyla kapanır (saha.ts dmo1KesifPlanlariniEsitle). Keşif durum listesine "Yerine Geçti" eklenir.
ALTER TABLE kesif DROP CONSTRAINT IF EXISTS kesif_durum_check;
ALTER TABLE kesif ADD CONSTRAINT kesif_durum_check CHECK (durum IN ('Planlandı', 'Tamamlandı', 'Durduruldu', 'Yerine Geçti'));
