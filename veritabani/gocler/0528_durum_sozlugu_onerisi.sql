-- YG-634: birleşik durum sözlüğündeki değişiklik önerilir, CEO onaylar; onaylanınca uygulanır ve belgelerin uyarlanması görevi doğar.
CREATE TABLE durum_sozlugu_onerisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), kayit_turu text NOT NULL, hedef_durum text NOT NULL, veriler jsonb NOT NULL, oneren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  durum text NOT NULL DEFAULT 'Onayda' CHECK (durum IN ('Onayda', 'Uygulandı', 'Reddedildi')), zaman timestamptz NOT NULL DEFAULT now(), karar_zamani timestamptz
);
CREATE TRIGGER durum_sozlugu_onerisi_iz AFTER UPDATE OR DELETE ON durum_sozlugu_onerisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON durum_sozlugu_onerisi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('durum_sozlugu_onerisi', 'Onayda', 'Kayıt onay zincirinde, sıradaki makamın kararını bekliyor; içerik değiştirilemez.', 'Yetkili rol öneriyi kaydedince', 'CEO kararıyla', 'CEO', ARRAY['Uygulandı', 'Reddedildi'], false, false, 'Onay kartı', NULL),
  ('durum_sozlugu_onerisi', 'Uygulandı', 'Karar veya değişiklik sisteme ya da işe uygulandı.', 'CEO onaylayınca', 'Yok', 'CEO', '{}'::text[], false, false, NULL, NULL),
  ('durum_sozlugu_onerisi', 'Reddedildi', 'Kayıt yetkili makam tarafından kabul edilmedi; kayıt sonuç doğurmaz, gerekçe kayıtlıdır.', 'CEO reddedince', 'Yok', 'CEO', '{}'::text[], true, false, NULL, NULL)
ON CONFLICT DO NOTHING;
