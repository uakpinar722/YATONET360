SELECT to_regclass('deneme_sorunu') IS NOT NULL AND EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'deneme_sorunu_iz') AS tamam, 'Deneme sorunu bildirimi' AS ad;
