-- 0724 geri dönüş: keşifsiz teklif izni alanı kaldırılır (verilmiş izinler denetim izinde kalır).
ALTER TABLE dosya DROP COLUMN IF EXISTS kesifsiz_teklif_izni;
