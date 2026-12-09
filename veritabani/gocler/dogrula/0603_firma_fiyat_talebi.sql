SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'firma_fiyat_talebi') AS tamam, 'Yurt dışı fiyat talebi tablosu' AS ad;
