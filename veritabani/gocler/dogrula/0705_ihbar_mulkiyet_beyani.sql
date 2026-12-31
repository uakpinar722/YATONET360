-- SDL-K7 (0705) doğrulaması: ihbardaki mülkiyet beyanı sütunu yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'talep' AND column_name = 'mulkiyet_beyani') AS tamam, 'SDL-K7: talep.mulkiyet_beyani' AS ad;
