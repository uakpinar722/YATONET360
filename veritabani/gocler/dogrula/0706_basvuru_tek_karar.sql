-- SDL-M1 (0706) doğrulaması: branş önerisinin karar önerisi bağı yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'brans_yetkinlik_onerisi' AND column_name = 'karar_onerisi_ref') AS tamam, 'SDL-M1: brans_yetkinlik_onerisi.karar_onerisi_ref' AS ad;
