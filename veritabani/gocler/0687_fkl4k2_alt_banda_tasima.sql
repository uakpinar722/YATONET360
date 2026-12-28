-- FKL4-K2 (CEO 28.12.2026): "Bandın altında kalan her kalem, otomatik olarak alt bant değerine taşınsın." Kartelalı teklif kaleminde satış (firma × katsayı) satış bandının
-- altındaysa alt bant değerine taşınır (teklif.ts kalemHesapla); taşınan kalem LGM iç ekranında "Alt banda taşındı" notuyla görünür. Dışa giden belgede not yazılmaz.
-- Mevcut teklif kalemleri geriye dönük değiştirilmez.
ALTER TABLE fiyat_teklifi_kalemi ADD COLUMN IF NOT EXISTS alt_banda_tasindi boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN fiyat_teklifi_kalemi.alt_banda_tasindi IS 'FKL4-K2: satış bandın altındaydı, alt bant değerine taşındı (yalnız LGM iç ekranında)';
