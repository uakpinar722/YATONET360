-- 0670 geri dönüş: izler ve zaman damgaları kaldırılır.
DROP TRIGGER IF EXISTS birim_gocu_0666_iz ON birim_gocu_0666;
DROP TRIGGER IF EXISTS karne_gocu_0668_iz ON karne_gocu_0668;
ALTER TABLE birim_gocu_0666 DROP COLUMN IF EXISTS olusturma_zamani;
ALTER TABLE karne_gocu_0668 DROP COLUMN IF EXISTS olusturma_zamani;
