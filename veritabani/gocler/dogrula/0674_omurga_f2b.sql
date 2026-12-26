-- F2b (0674) doğrulaması: teklif onay kaydında onaylayan taraf sütunu ve izinli değerleri yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sigorta_onayi' AND column_name = 'onaylayan_taraf') AS tamam, 'F2b: onaylayan taraf sütunu' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM sigorta_onayi WHERE onaylayan_taraf IS NOT NULL AND onaylayan_taraf NOT IN ('Sigorta Şirketi', 'Eksper')) AS tamam, 'F2b: onaylayan taraf değerleri' AS ad;
