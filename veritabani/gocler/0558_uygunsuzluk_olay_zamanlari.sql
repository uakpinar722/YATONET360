-- YG-961: Kalite Kontrolörün uygunsuzluk yeniden kontrol süresi için olay zamanları. Sistem alanıdır, kullanıcıya gösterilmez; olay anında tetikleyiciyle yazılır.
-- Düzeltme bildirimi (firma yanıtı) ve yeniden kontrol sonucu; her yeni bildirim veya sonuçta son zaman tutulur.
ALTER TABLE uygunsuzluk ADD COLUMN duzeltme_bildirim_zamani timestamptz, ADD COLUMN yeniden_kontrol_zamani timestamptz;

CREATE OR REPLACE FUNCTION uygunsuzluk_olay_zamani() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.firma_yaniti IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.firma_yaniti IS DISTINCT FROM NEW.firma_yaniti) THEN NEW.duzeltme_bildirim_zamani := now(); END IF;
  IF NEW.yeniden_kontrol_sonucu IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.yeniden_kontrol_sonucu IS DISTINCT FROM NEW.yeniden_kontrol_sonucu OR OLD.statu IS DISTINCT FROM NEW.statu) THEN NEW.yeniden_kontrol_zamani := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER uygunsuzluk_olay_zamani BEFORE INSERT OR UPDATE ON uygunsuzluk FOR EACH ROW EXECUTE FUNCTION uygunsuzluk_olay_zamani();
