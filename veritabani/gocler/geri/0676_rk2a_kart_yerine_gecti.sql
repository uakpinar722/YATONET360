-- 0676 geri dönüş: "Yerine Geçti" ile kapanmış kartlar silinmez, "Geri Çekildi" durumuna döner (eski kısıtın kapanış değeri); durum ve izinli geçiş sözlükten çıkar.
UPDATE is_karti SET durum = 'Geri Çekildi' WHERE durum = 'Yerine Geçti';
ALTER TABLE is_karti DROP CONSTRAINT IF EXISTS is_karti_durum_check;
ALTER TABLE is_karti ADD CONSTRAINT is_karti_durum_check CHECK (durum IN ('Bekliyor', 'İade Edildi', 'Onaylandı', 'Reddedildi', 'Tamamlandı', 'Geri Çekildi'));
UPDATE durum_sozlugu SET izinli_gecisler = array_remove(izinli_gecisler, 'Yerine Geçti') WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor';
DELETE FROM durum_sozlugu WHERE kayit_turu = 'is_karti' AND durum = 'Yerine Geçti';
