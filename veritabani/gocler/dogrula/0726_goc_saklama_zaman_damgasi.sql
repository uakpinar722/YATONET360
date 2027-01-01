-- K34 (0726) doğrulaması: üç saklama tablosunda kayit_zamani sütunu vardır.
SELECT (SELECT count(*) FROM information_schema.columns WHERE column_name = 'kayit_zamani' AND table_name IN ('karne_gocu_0720', 'goc_0721_izin', 'karne_gocu_0722')) = 3 AS tamam, 'K34: göç saklama tablolarında zaman damgası' AS ad;
