-- SDL-M10 (0710) doğrulaması: kurum bilgi talebi vergi alanlarını kabul eder.
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kurum_bilgi_talebi_alan_check' AND pg_get_constraintdef(oid) LIKE '%vergi_no%') AS tamam, 'SDL-M10: kurum_bilgi_talebi_alan_check vergi alanları' AS ad;
