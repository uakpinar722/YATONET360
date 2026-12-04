-- YG-508, YG-498: sistem içi bildirim kullanıcının etkin mobil cihazlarına anlık bildirim (Android FCM, iOS APNs) olarak gider; kilit ekranında yalnız sabit metin görünür.
CREATE TABLE mobil_anlik_bildirim (
  bildirim_ref uuid NOT NULL REFERENCES bildirim (kimlik),
  cihaz_ref uuid NOT NULL REFERENCES mobil_cihaz (kimlik),
  durum text NOT NULL CHECK (durum IN ('Gönderildi', 'Geçersiz Belirteç', 'Hata')),
  hata text,
  zaman timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bildirim_ref, cihaz_ref)
);
GRANT SELECT, INSERT ON mobil_anlik_bildirim TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'mobil_anlik_bildirim', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, 'Son durum', 'Sistem', '{}'::text[], false, false, NULL, NULL
FROM (VALUES ('Gönderildi', 'Anlık bildirim sağlayıcıya iletildi.', 'Sağlayıcı kabul edince'),
             ('Geçersiz Belirteç', 'Sağlayıcı cihaz belirtecini geçersiz saydı; cihaz kaydı iptal edildi.', 'Sağlayıcı belirteci reddedince'),
             ('Hata', 'Gönderim sağlayıcı hatasıyla yapılamadı.', 'Sağlayıcı hata döndürünce')) d(durum, anlam, giris);
