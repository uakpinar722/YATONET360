SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'baglama_noktasi' AND column_name = 'konum_kaynagi') AS tamam, 'GEO: konum kaynağı' AS ad;
