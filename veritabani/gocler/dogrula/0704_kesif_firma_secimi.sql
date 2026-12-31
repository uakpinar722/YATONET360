-- SDL-K10 (0704) doğrulaması: açılışta seçilen keşif firması sütunu yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'dosya' AND column_name = 'kesif_firma_ref') AS tamam, 'SDL-K10: dosya.kesif_firma_ref' AS ad;
