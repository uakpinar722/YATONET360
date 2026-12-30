-- SRT-D (CEO 30.12.2026): Duyuru Şeridi talebinde Tür = "Diğer" seçilince kullanıcının yazdığı tür adı ayrı sütunda tutulur (tur 'Diğer' kalır;
-- duyuru_seridi_tur_check sabit listesi değişmez). Ad yalnız Diğer türde yazılır ve 3–60 karakterdir; yeni talepte zorunluluğu API denetler (eski Diğer kayıtları adsız kalabilir).
ALTER TABLE duyuru_seridi ADD COLUMN IF NOT EXISTS tur_diger text;
ALTER TABLE duyuru_seridi DROP CONSTRAINT IF EXISTS duyuru_seridi_tur_diger_check;
ALTER TABLE duyuru_seridi ADD CONSTRAINT duyuru_seridi_tur_diger_check CHECK ((tur = 'Diğer' OR tur_diger IS NULL) AND (tur_diger IS NULL OR length(btrim(tur_diger)) BETWEEN 3 AND 60));
COMMENT ON COLUMN duyuru_seridi.tur_diger IS 'SRT-D (0699): tür Diğer ise kullanıcının yazdığı tür adı (3–60 karakter)';
