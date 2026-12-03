-- YG-1698: CRM paydaş kayıtları (sigorta şirketi, sigorta brokeri, sigorta acentesi, kurumsal müşteri, yat sahibi, yat brokeri).
CREATE TABLE paydas_kaydi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paydas_no text NOT NULL UNIQUE,
  tur text NOT NULL CHECK (tur IN ('Sigorta Şirketi', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Kurumsal Müşteri', 'Yat Sahibi', 'Yat Brokeri')),
  unvan text NOT NULL CHECK (length(trim(unvan)) > 0),
  sigorta_tsb_kodu text REFERENCES sigorta_sirketi (tsb_kodu),
  kisi_turu text NOT NULL CHECK (kisi_turu IN ('Gerçek kişi', 'Tüzel kişi')),
  vergi_no text,
  yetkili_ad text,
  yetkili_gorev text,
  telefon text,
  eposta text,
  adres text,
  il text,
  notlar text,
  durum text NOT NULL DEFAULT 'Aktif' CHECK (durum IN ('Aktif', 'Pasif')),
  kaydeden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  guncelleme_zamani timestamptz
);
CREATE SEQUENCE paydas_no;
CREATE TRIGGER paydas_kaydi_iz AFTER UPDATE OR DELETE ON paydas_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON paydas_kaydi TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE paydas_no TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'paydas_kaydi', d.durum, s.is_anlami, d.giris, d.cikis, 'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Aktif', 'Paydaş kaydı açılınca', 'Pasife alınınca Pasif', ARRAY['Pasif']::text[]), ('Pasif', 'Paydaşla ilişki sona erince', 'Yeniden etkinleştirilince Aktif', ARRAY['Aktif']::text[])) d(durum, giris, cikis, gecis)
CROSS JOIN LATERAL (SELECT coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), CASE d.durum WHEN 'Aktif' THEN 'Kayıt geçerli ve kullanımda.' ELSE 'Kayıt kullanım dışı; geçmiş için korunur.' END) is_anlami) s;

-- YG-517: dosya tarafının telefon numarası sahipliği ve güncelliği; numaraya giden tek kullanımlık bağlantı açılınca doğrulanır.
ALTER TABLE dosya_tarafi ADD COLUMN iletisim_dogrulama_zamani timestamptz;
CREATE TABLE numara_dogrulama (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_tarafi_ref uuid NOT NULL REFERENCES dosya_tarafi (kimlik),
  telefon text NOT NULL,
  jeton_ozeti text NOT NULL UNIQUE,
  isteyen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  son_gecerlilik timestamptz NOT NULL,
  dogrulama_zamani timestamptz
);
CREATE TRIGGER numara_dogrulama_iz AFTER UPDATE OR DELETE ON numara_dogrulama FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON numara_dogrulama TO yatonet_uygulama;

-- YG-1466: platform bildirim e-postasından açılan sosyal medya kaydı.
ALTER TABLE sosyal_medya_kaydi DROP CONSTRAINT sosyal_medya_kaydi_kaynak_check;
ALTER TABLE sosyal_medya_kaydi ADD CONSTRAINT sosyal_medya_kaydi_kaynak_check CHECK (kaynak IN ('Personel Bildirimi', 'Haftalık Tarama', 'Platform Bildirimi'));
