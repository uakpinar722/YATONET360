-- DNT-162: kalite planının yeni sürümü onaylanınca önceki onaylı sürüm "Yerine Geçti" olur; gereklilik ve kabul kapısı yalnız güncel planı okur.
ALTER TABLE kalite_plani DROP CONSTRAINT kalite_plani_durum_check;
ALTER TABLE kalite_plani ADD CONSTRAINT kalite_plani_durum_check CHECK (durum IN ('Onay Bekliyor', 'Onaylı', 'Reddedildi', 'Yerine Geçti'));
UPDATE kalite_plani p SET durum = 'Yerine Geçti' WHERE p.durum = 'Onaylı' AND EXISTS (SELECT 1 FROM kalite_plani n WHERE n.dosya_ref = p.dosya_ref AND n.durum = 'Onaylı' AND n.surum > p.surum);
-- Durum sözlüğü: yeni değerlerin iş anlamı (DNT-162 kalite planı, DNT-Ö5 alacak düzeltmesi).
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT d.tur, d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, false, false, NULL, NULL -- aynı durum adı her kayıt türünde aynı anlamı taşır
FROM (VALUES ('kalite_plani', 'Yerine Geçti', 'Planın yeni sürümü onaylandı; bu sürüm artık geçerli değildir.', 'Aynı dosyada daha yeni bir plan sürümü onaylanınca', 'Yok', 'Teknik Yönetici', '{}'::text[]),
             ('alacak_duzeltmesi', 'Belge Bekleniyor', 'Bakiye düzeltmesi kaydedildi; muhasebeciden düzeltme belgesi (iade faturası, alacak kaydı) bekleniyor.', 'İtiraz kabul edilince veya Alacak Silme / Şüpheli Alacak kararı onaylanınca', 'Muhasebe ve Finans Müdürü belge numarasını ve tarihini girince', 'Muhasebe ve Finans Müdürü', ARRAY['Tamamlandı']::text[]),
             ('alacak_duzeltmesi', 'Tamamlandı', 'Düzeltme belgesi muhasebeciden alındı ve kaydedildi.', 'Belge numarası ve tarihi girilince', 'Yok', 'Muhasebe ve Finans Müdürü', '{}'::text[])) d(tur, durum, anlam, giris, cikis, rol, gecis)
ON CONFLICT DO NOTHING;
