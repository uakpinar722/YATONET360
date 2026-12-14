SELECT pg_get_constraintdef(oid) LIKE '%Sigorta Eksperi%' AS tamam, 'Paydaş türü: Sigorta Eksperi, Yat Yetkilisi' AS ad FROM pg_constraint WHERE conname = 'paydas_kaydi_tur_check';
