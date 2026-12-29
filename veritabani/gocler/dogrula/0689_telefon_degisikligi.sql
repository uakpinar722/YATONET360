-- OND-06 (0689) doğrulaması: telefon değişikliği talep tablosu vardır.
SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'telefon_degisikligi') AS tamam, 'OND-06: telefon değişikliği talep tablosu' AS ad;
