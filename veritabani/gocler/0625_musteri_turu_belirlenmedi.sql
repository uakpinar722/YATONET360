-- MT-3 (CEO 14.12.2026): Acil Çağrı formunda müşteri türü "Diğer / Bilinmiyor" seçilebilir; açıklama zorunludur. Dosya "Belirlenmedi" türüyle açılır,
-- Dosya Sorumlusu üç türden birini seçene kadar fiyat teklifi hazırlanamaz. Diğer formlarda üç tür sürer.
ALTER TABLE dosya DROP CONSTRAINT dosya_musteri_turu_check;
ALTER TABLE dosya ADD CONSTRAINT dosya_musteri_turu_check CHECK (musteri_turu IN ('Sigorta Şirketi', 'Kurumsal Müşteri', 'Bireysel Müşteri', 'Belirlenmedi'));
ALTER TABLE dosya ADD COLUMN musteri_turu_aciklama text;
ALTER TABLE dosya ADD CONSTRAINT dosya_musteri_turu_aciklama_check CHECK (musteri_turu <> 'Belirlenmedi' OR length(trim(musteri_turu_aciklama)) > 0);
