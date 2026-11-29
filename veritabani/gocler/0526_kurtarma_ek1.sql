-- YG-645 (FR-OPS-008 kurtarma bölümü): Kurtarma, Çekme ve Dalgıçlık Hizmet Sağlayıcı Sözleşmesi Ek-1 Operasyonel İş Emri ve Onay Formu.
-- Dosya Sorumlusu hazırlar, Operasyon Yöneticisi onaylar, hizmet sağlayıcı portalda kabul eder; değişiklik yeni sürümdür.
CREATE TABLE kurtarma_ek1 (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), operasyon_ref uuid NOT NULL REFERENCES kurtarma_operasyonu (kimlik), surum integer NOT NULL, veriler jsonb NOT NULL,
  durum text NOT NULL DEFAULT 'Onayda' CHECK (durum IN ('Onayda', 'Onaylandı', 'Kabul Edildi', 'Reddedildi', 'Yerine Geçti')),
  hazirlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), hazirlama_zamani timestamptz NOT NULL DEFAULT now(), onay_zamani timestamptz,
  kabul_eden_ref text REFERENCES kullanici_hesabi (kimlik), kabul_zamani timestamptz, UNIQUE (operasyon_ref, surum)
);
CREATE TRIGGER kurtarma_ek1_iz AFTER UPDATE OR DELETE ON kurtarma_ek1 FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON kurtarma_ek1 TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('kurtarma_ek1', 'Onayda', 'Kayıt onay zincirinde, sıradaki makamın kararını bekliyor; içerik değiştirilemez.', 'Dosya Sorumlusu Ek-1 satırlarını doldurunca', 'Operasyon Yöneticisi kararıyla', 'Operasyon Yöneticisi', ARRAY['Onaylandı', 'Reddedildi', 'Yerine Geçti'], false, false, 'Onay kartı', NULL),
  ('kurtarma_ek1', 'Onaylandı', 'Kayıt son yetkili makam tarafından kabul edildi ve sonuç doğurur.', 'Operasyon Yöneticisi onaylayınca', 'Hizmet sağlayıcı kabul edince veya yeni sürüm açılınca', 'Hizmet Sağlayıcı', ARRAY['Kabul Edildi', 'Yerine Geçti'], false, false, 'Portal bildirimi', NULL),
  ('kurtarma_ek1', 'Kabul Edildi', 'Kayıt değerlendirildi ve kabul edildi.', 'Hizmet sağlayıcı portalda kabul edince', 'Yeni sürüm açılınca', 'Dosya Sorumlusu', ARRAY['Yerine Geçti'], false, false, NULL, NULL),
  ('kurtarma_ek1', 'Reddedildi', 'Kayıt yetkili makam tarafından kabul edilmedi; kayıt sonuç doğurmaz, gerekçe kayıtlıdır.', 'Onay zincirinde reddedilince', 'Yok', 'Operasyon Yöneticisi', '{}'::text[], true, false, NULL, NULL),
  ('kurtarma_ek1', 'Yerine Geçti', 'Kaydın yeni sürümü yürürlüğe girdi; bu sürüm yalnız geçmiş için saklanır.', 'Yeni sürüm hazırlanınca', 'Yok', 'Dosya Sorumlusu', '{}'::text[], false, false, NULL, NULL)
ON CONFLICT DO NOTHING;
