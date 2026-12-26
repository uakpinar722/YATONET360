-- F2 ek (0675) doğrulaması: söküm ve numune beyanı sütunları yerindedir; eski adla kart türü kalmamıştır.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'is_emri' AND column_name IN ('kesif_sokum_numune', 'kesif_sokum_aciklamasi')) = 2 AS tamam, 'AÇ-4: söküm ve numune beyanı sütunları' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM is_karti WHERE tur = 'Sigortaya Gönderim Teyidi') AS tamam, 'AÇ-6: Dış Gönderim Teyidi kart türü' AS ad;
