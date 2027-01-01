-- K36 (0728) doğrulaması: arşiv sütunları vardır; pasif ders arşivsiz kalmaz; arşivlenen üç senaryo etkin değildir.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name IN ('akademi_ders', 'egitim_senaryosu') AND column_name IN ('arsiv_tarihi', 'yerine_gecen', 'arsiv_gerekcesi')) = 6
  AND NOT EXISTS (SELECT 1 FROM akademi_ders WHERE NOT aktif AND arsiv_tarihi IS NULL)
  AND NOT EXISTS (SELECT 1 FROM egitim_senaryosu WHERE kod IN ('EGT-TK-02', 'EGT-TK-03', 'EGT-TK-21') AND aktif) AS tamam, 'K36: içerik arşivi' AS ad;
