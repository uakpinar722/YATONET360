SELECT NOT EXISTS (SELECT 1 FROM baglama_noktasi WHERE bolge = '5. Antalya') AND EXISTS (SELECT 1 FROM bolge_katsayisi WHERE bolge = '5. Orta Akdeniz') AS tamam, 'Orta Akdeniz bölge adı' AS ad;
