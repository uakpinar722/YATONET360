-- BKD-1 (0701) doğrulaması: iş emrinde durdurma öncesi statü sütunu yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_emri' AND column_name = 'durdurma_onceki_statu') AS tamam, 'BKD-1: iş emri durdurma öncesi statü sütunu' AS ad;
