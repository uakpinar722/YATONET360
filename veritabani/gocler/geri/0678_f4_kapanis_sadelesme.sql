-- 0678 geri dönüş: veri silinmez. Kendiliğinden yapılmış performans değerlendirmelerinde değerlendiren olarak dosyanın Dosya Sorumlusu yazılır ve zorunluluk geri gelir;
-- yeni sütunlar kaldırılır (firma ön koşul işaretleri, tek onaylı kapanış işareti, üçüncü taraf bilgisi cevabı; arşiv devri kaydı dosya_arsiv_devri tablosunda kalır).
UPDATE dosya_performans p SET degerlendiren_ref = d.dosya_sorumlusu_ref FROM dosya d WHERE d.kimlik = p.dosya_ref AND p.degerlendiren_ref IS NULL;
ALTER TABLE dosya_performans DROP CONSTRAINT IF EXISTS dosya_performans_degerlendiren_check;
ALTER TABLE dosya_performans ALTER COLUMN degerlendiren_ref SET NOT NULL;
ALTER TABLE dosya_performans DROP COLUMN IF EXISTS kendiliginden;
ALTER TABLE kapanis_kontrolu DROP COLUMN IF EXISTS bilgi_iadesi_aciklama;
ALTER TABLE kapanis_kontrolu DROP COLUMN IF EXISTS bilgi_iadesi;
ALTER TABLE kapanis_kontrolu DROP COLUMN IF EXISTS tek_onay;
ALTER TABLE is_emri DROP COLUMN IF EXISTS firma_on_kosul;
