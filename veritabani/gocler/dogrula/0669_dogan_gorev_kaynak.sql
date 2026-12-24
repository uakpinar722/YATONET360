-- DGV-1 (0669) doğrulaması: kaynak kod sütunu yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_karti' AND column_name = 'kaynak_kod') AS tamam, 'DGV-1: doğan görev kaynak kodu' AS ad;
