-- 0704 geri dönüş: açılışta seçilen keşif firması sütunu kaldırılır (yayımlanmış keşif iş emirleri yerinde kalır).
ALTER TABLE dosya DROP COLUMN IF EXISTS kesif_firma_ref;
