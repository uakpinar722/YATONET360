-- 0642 geri dönüş.
UPDATE kalite_plani SET durum = 'Onaylı' WHERE durum = 'Yerine Geçti';
ALTER TABLE kalite_plani DROP CONSTRAINT kalite_plani_durum_check;
ALTER TABLE kalite_plani ADD CONSTRAINT kalite_plani_durum_check CHECK (durum IN ('Onay Bekliyor', 'Onaylı', 'Reddedildi'));
DELETE FROM durum_sozlugu WHERE (kayit_turu = 'kalite_plani' AND durum = 'Yerine Geçti') OR kayit_turu = 'alacak_duzeltmesi';
