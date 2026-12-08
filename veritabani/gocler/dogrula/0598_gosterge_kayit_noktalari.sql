SELECT count(*) = 1 AS tamam, 'gösterge kayıt noktaları' AS ad FROM information_schema.columns WHERE table_name = 'yayin_seti' AND column_name = 'planlanan_tarih';
