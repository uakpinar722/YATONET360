-- 0699 geri dönüş: Diğer tür adı yazılmış şerit varsa geri dönüş yapılmaz (kayıt silinmez); yoksa kısıt ve sütun kaldırılır.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM duyuru_seridi WHERE tur_diger IS NOT NULL) THEN RAISE EXCEPTION 'Diğer tür adı yazılmış şerit var; 0699 geri alınamaz.'; END IF;
END $$;
ALTER TABLE duyuru_seridi DROP CONSTRAINT IF EXISTS duyuru_seridi_tur_diger_check;
ALTER TABLE duyuru_seridi DROP COLUMN IF EXISTS tur_diger;
