-- DMO-1 (0686) doğrulaması: keşif "Yerine Geçti" durumu sözlükte ortak anlamla tanımlıdır.
SELECT EXISTS (SELECT 1 FROM durum_sozlugu WHERE kayit_turu = 'kesif' AND durum = 'Yerine Geçti' AND is_anlami = (SELECT is_anlami FROM durum_sozlugu WHERE kayit_turu = 'is_karti' AND durum = 'Yerine Geçti')) AS tamam,
  'DMO-1: keşif Yerine Geçti durum sözlüğünde' AS ad;
