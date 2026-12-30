-- 0697 geri dönüş: Diğer kanallı belge varsa geri dönüş yapılmaz (kayıt silinmez); yoksa sütun ve Diğer değeri kaldırılır, eski kanal kısıtı geri gelir.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM belge WHERE kaynak_kanali = 'Diğer') THEN RAISE EXCEPTION 'Diğer kanallı belge var; 0697 geri alınamaz.'; END IF;
END $$;
ALTER TABLE belge DROP CONSTRAINT IF EXISTS belge_kaynak_kanali_diger_check, DROP CONSTRAINT IF EXISTS belge_kaynak_kanali_check;
ALTER TABLE belge ADD CONSTRAINT belge_kaynak_kanali_check CHECK (kaynak_kanali IN ('WhatsApp', 'E-posta', 'Elden', 'Firma Portalı', 'Sistem'));
ALTER TABLE belge DROP COLUMN IF EXISTS kaynak_kanali_diger;
