-- K34 (KŞF-1 karar 113, istisna karar 114; CEO 01.01.2027): "Keşif yapmadan teklif olmaz." Keşif yapılmadan teklif hazırlanması gereken durumda
-- Operasyon Müdürü (vekili ya da ikizi dahil) veya Teknik Müdür gerekçeyle izin verir; ayrı onay kartı açılmaz. İzin dosyada tek alanda tutulur
-- (veren, rol, zaman, gerekçe) ve denetim izine de yazılır.
ALTER TABLE dosya ADD COLUMN IF NOT EXISTS kesifsiz_teklif_izni jsonb;
COMMENT ON COLUMN dosya.kesifsiz_teklif_izni IS 'K34 (0724, karar 114): keşifsiz teklif izni {veren, rol, zaman, gerekce}; doluysa keşif engeli (KŞF-1) uygulanmaz';
