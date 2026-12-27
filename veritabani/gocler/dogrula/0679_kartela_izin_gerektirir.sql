-- F5/AÇ-K5 (0679) doğrulaması: kartela kaleminde izin gerektirir işareti yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kartela_kalemi' AND column_name = 'izin_gerektirir' AND is_nullable = 'NO') AS tamam, 'F5/AÇ-K5: kartela izin gerektirir işareti' AS ad;
