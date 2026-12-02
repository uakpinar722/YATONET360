-- 0558 geri dönüş
DROP TRIGGER uygunsuzluk_olay_zamani ON uygunsuzluk;
DROP FUNCTION uygunsuzluk_olay_zamani();
ALTER TABLE uygunsuzluk DROP COLUMN duzeltme_bildirim_zamani, DROP COLUMN yeniden_kontrol_zamani;
