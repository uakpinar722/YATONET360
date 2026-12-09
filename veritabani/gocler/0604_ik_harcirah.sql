-- HRC-1 (CEO 09.12.2026 "tutarı sen belirle ve gir"): yurt dışı görevlendirme günlük harcırahı 60,00 EUR.
-- Konaklama ve ulaşım gerçek tutarla ayrıca ödendiğinden (YG-1492) harcırah yemek, yerel ulaşım ve küçük giderleri karşılar;
-- yurt içi günlük yemek sınırı 25,00 EUR'dur. Değer sistem varsayılanıdır (giren kişi boş); Ticari İşler Direktörü ekrandan değiştirir.
ALTER TABLE ik_parametresi ALTER COLUMN giren_ref DROP NOT NULL;
INSERT INTO ik_parametresi (kod, deger, giren_ref) VALUES ('harcirah_gunluk_eur', 60.00, NULL) ON CONFLICT (kod) DO NOTHING;
