-- 0685 geri dönüş: "Yerine Geçti" ile kapanmış keşif planları yeniden Planlandı olur; durum listesi önceki haline döner.
UPDATE kesif SET durum = 'Planlandı' WHERE durum = 'Yerine Geçti';
ALTER TABLE kesif DROP CONSTRAINT IF EXISTS kesif_durum_check;
ALTER TABLE kesif ADD CONSTRAINT kesif_durum_check CHECK (durum IN ('Planlandı', 'Tamamlandı', 'Durduruldu'));
