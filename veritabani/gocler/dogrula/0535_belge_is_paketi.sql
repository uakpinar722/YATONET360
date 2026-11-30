SELECT count(*) = 2 AS tamam, 'belge iş emri ve üreten kuruluş' AS ad FROM information_schema.columns WHERE table_name = 'belge' AND column_name IN ('is_emri_ref', 'ureten_kurulus_ref');
