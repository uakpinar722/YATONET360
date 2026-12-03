-- 0571 düzeltmesi: PostgreSQL düzenli ifadede tekrar sınırı 255'tir; Meta şablon adı biçimi ve 512 karakter sınırı ayrı denetlenir.
ALTER TABLE whatsapp_sablonu DROP CONSTRAINT whatsapp_sablonu_meta_adi_check;
ALTER TABLE whatsapp_sablonu ADD CONSTRAINT whatsapp_sablonu_meta_adi_check CHECK (meta_adi ~ '^[a-z0-9_]+$' AND length(meta_adi) <= 512);
