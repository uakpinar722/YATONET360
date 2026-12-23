-- 0646 geri dönüşü kapalıdır (R01D-K2, CEO 23.12.2026, A). Göç 48 rolü 22 role birleştirir ve üzerine yazdığı değerleri saklamaz;
-- kısmi geri dönüş eski rolleri sahipsiz açar, müdürleri alt rolde bırakır ve birleşen izinleri geri almaz.
-- Geri dönüş yalnız göç öncesi alınan yedekten yapılır (kilavuz/GERI_YUKLEME_PROSEDURU.md); canlıya geçişten önce yedek zorunludur.
DO $$ BEGIN RAISE EXCEPTION 'R01 (0646) geri dönüşü desteklenmez; göç öncesi yedekten geri yükleyiniz (GERI_YUKLEME_PROSEDURU).'; END $$;
