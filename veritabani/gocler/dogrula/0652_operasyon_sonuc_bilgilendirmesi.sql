SELECT (SELECT count(*) FROM information_schema.columns WHERE table_name = 'kurtarma_sonuc' AND column_name IN ('belge_no', 'ek_hizmet_kaydi', 'yaralanma_bildirimi')) = 3
   AND pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'belge_uretim_tur_check')) LIKE '%Operasyon Sonuç Bilgilendirmesi%' AS tamam,
  'YG-2086 KLN-2: Operasyon Sonuç Bilgilendirmesi (yat sahibi nüshası)' AS ad;
