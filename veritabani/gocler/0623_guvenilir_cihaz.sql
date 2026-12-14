-- BH-1 (CEO 14.12.2026): web girişinde "Bu cihazı 30 gün hatırla". İşaretlenen cihazda 30 gün doğrulama kodu sorulmaz, yalnız parola;
-- ayrıcalıklı hesapta uygulanmaz. Oturum kuralları (YG-1153) aynen geçerlidir. Belirtecin yalnız özeti saklanır.
CREATE TABLE guvenilir_cihaz (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  belirtec_ozeti text NOT NULL UNIQUE,
  durum text NOT NULL DEFAULT 'Aktif' CHECK (durum IN ('Aktif', 'İptal')),
  son_gecerlilik timestamptz NOT NULL,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  son_kullanim_zamani timestamptz,
  kaynak_adres text,
  iptal_nedeni text,
  iptal_zamani timestamptz,
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  CHECK (durum = 'Aktif' OR iptal_zamani IS NOT NULL)
);
CREATE INDEX guvenilir_cihaz_kullanici ON guvenilir_cihaz (kullanici_ref) WHERE durum = 'Aktif';
CREATE TRIGGER guvenilir_cihaz_iz AFTER UPDATE OR DELETE ON guvenilir_cihaz FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON guvenilir_cihaz TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'guvenilir_cihaz', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Sistem', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Aktif', 'Cihaz hatırlanıyor; geçerlilik süresince bu cihazda doğrulama kodu sorulmaz.', 'Kullanıcı doğrulama kodu adımında "Bu cihazı 30 gün hatırla"yı işaretleyince', 'Kullanıcı unutturunca, parola değişince veya hesap kurtarılınca İptal; geçerlilik süresi dolan kayıt kendiliğinden geçersizdir', ARRAY['İptal']::text[]),
             ('İptal', 'Kayıt sonuçlanmadan geçersiz kılındı; sonuç doğurmaz.', 'Kullanıcı unutturunca, parola değişince veya hesap kurtarılınca', 'Yok', '{}'::text[])) d(durum, anlam, giris, cikis, gecis)
ON CONFLICT DO NOTHING;
