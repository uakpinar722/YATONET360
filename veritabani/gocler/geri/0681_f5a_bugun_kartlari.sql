-- 0681 geri dönüş: periyodik işteki pasif gerekçesi sütunu kaldırılır (tanımların aktif/pasif durumu korunur). Program yazımı iç ilerleme raporlarında hazırlayan
-- boş olduğundan NOT NULL kısıtı yalnız bu kayıtlar yokken geri konur; kayıt silinmez.
ALTER TABLE periyodik_is DROP COLUMN IF EXISTS pasif_gerekcesi;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM ic_ilerleme_raporu WHERE hazirlayan_ref IS NULL) THEN ALTER TABLE ic_ilerleme_raporu ALTER COLUMN hazirlayan_ref SET NOT NULL; END IF; END $$;
UPDATE durum_sozlugu SET cikis_kosulu = 'Müdür Yardımcısı veriyi kaydedince Hazırlanıyor' WHERE kayit_turu = 'sigorta_performans_raporu' AND durum = 'Veri Bekleniyor';
UPDATE durum_sozlugu SET giris_kosulu = 'Veri kaydedilince veya onaydan iade edilince' WHERE kayit_turu = 'sigorta_performans_raporu' AND durum = 'Hazırlanıyor';
