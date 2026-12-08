SELECT count(*) = 3 AS tamam, 'sunucu ajanı ve e-imza tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('guvenlik_sunucu_envanteri', 'belge_imza_talebi', 'belge_imza_dogrulama');
