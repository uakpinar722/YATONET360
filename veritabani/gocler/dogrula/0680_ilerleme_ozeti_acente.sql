-- ADM45-K2 (0680) doğrulaması: dosya tarafında ilerleme özeti isteği işareti yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya_tarafi' AND column_name = 'ilerleme_ozeti_ister' AND is_nullable = 'NO') AS tamam, 'ADM45-K2: acente ve broker ilerleme özeti isteği' AS ad;
