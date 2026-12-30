-- ESK-1 A (CEO 30.12.2026): yöneticinin Gecikmiş Dosya İşleri listesinden kart sahibine gönderdiği öncelikli hatırlatma. Kartta son hatırlatma zamanı
-- ve hatırlatan yönetici rolü tutulur (kart başına 24 saatte en çok bir kez; sahibin kartında vurgulu not). Kayıt silinmez, işlem izi ayrıca yazılır.
ALTER TABLE is_karti ADD COLUMN IF NOT EXISTS hatirlatma_zamani timestamptz, ADD COLUMN IF NOT EXISTS hatirlatan_rol text;
COMMENT ON COLUMN is_karti.hatirlatma_zamani IS 'ESK-1 (0696): yöneticinin son gecikme hatırlatması';
COMMENT ON COLUMN is_karti.hatirlatan_rol IS 'ESK-1 (0696): hatırlatan yönetici rolü';
