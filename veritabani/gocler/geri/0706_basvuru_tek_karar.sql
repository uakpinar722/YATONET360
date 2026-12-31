-- 0706 geri dönüş: branş önerisinin karar önerisi bağı kaldırılır (kesinleşmiş branş yetkinlikleri brans_yetkinligi tablosunda kalır).
DROP INDEX IF EXISTS brans_yetkinlik_onerisi_karar;
ALTER TABLE brans_yetkinlik_onerisi DROP COLUMN IF EXISTS karar_onerisi_ref;
