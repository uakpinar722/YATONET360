-- RK2-A (0676) doğrulaması: iş kartı durumlarında "Yerine Geçti" vardır, sözlükte tanımlıdır ve Bekliyor durumundan izinli geçiştir.
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'is_karti_durum_check' AND pg_get_constraintdef(oid) LIKE '%Yerine Geçti%') AS tamam, 'RK2-A: iş kartı durum kısıtı' AS ad;
SELECT EXISTS (SELECT 1 FROM durum_sozlugu WHERE kayit_turu = 'is_karti' AND durum = 'Yerine Geçti') AND EXISTS (SELECT 1 FROM durum_sozlugu WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor' AND 'Yerine Geçti' = ANY (izinli_gecisler)) AS tamam, 'RK2-A: durum sözlüğü' AS ad;
