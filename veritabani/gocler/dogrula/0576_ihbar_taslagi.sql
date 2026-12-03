SELECT count(*) = 2 AS tamam, 'ihbar taslağı tabloları' AS ad FROM information_schema.tables WHERE table_name IN ('eposta_sablon_kurali', 'ihbar_taslagi');
SELECT count(*) = 3 AS tamam, 'ihbar taslağı durumları' AS ad FROM durum_sozlugu WHERE kayit_turu = 'ihbar_taslagi';
