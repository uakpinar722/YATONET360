-- 0572 geri dönüş
ALTER TABLE whatsapp_sablonu DROP CONSTRAINT whatsapp_sablonu_meta_adi_check;
ALTER TABLE whatsapp_sablonu ADD CONSTRAINT whatsapp_sablonu_meta_adi_check CHECK (meta_adi ~ '^[a-z0-9_]{1,512}$');
