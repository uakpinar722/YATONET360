-- YG-513, YG-1365: gönderim teslim durumları birleşik durum sözlüğünde; ortak ad başka kayıtta varsa aynı anlam kullanılır.
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'gonderim', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Bilgi İşlem Müdürü', d.gecis, false, false, d.bildirim, NULL
FROM (VALUES
  ('Teslim Edildi', 'İleti alıcının cihazına ulaştı (sağlayıcı teslim raporu).', 'Sağlayıcı teslim raporu gelince', 'Okundu raporu gelince Okundu', ARRAY['Okundu']::text[], NULL),
  ('Okundu', 'İleti alıcı tarafından açıldı (sağlayıcı okundu raporu).', 'Sağlayıcı okundu raporu gelince', 'Son durum', '{}'::text[], NULL),
  ('Başarısız', 'İleti alıcıya teslim edilemedi (sağlayıcı hata raporu).', 'Sağlayıcı hata raporu gelince', 'Kanal doğrulanıp yeniden gönderim ayrı kayıttır', '{}'::text[], 'Dosya Sorumlusuna veya Operasyon Müdürüne kanal doğrulama bildirimi')
) d(durum, anlam, giris, cikis, gecis, bildirim)
ON CONFLICT (kayit_turu, durum) DO NOTHING;
