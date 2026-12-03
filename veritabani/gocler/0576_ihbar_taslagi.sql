-- YG-013: e-postayla gelen sigorta bildirimleri şablon kurallarına göre ayrıştırılıp dosya açılış taslağına dönüştürülür (yapay zekâya gönderilmez).
CREATE TABLE eposta_sablon_kurali (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gonderen_alan_adi text NOT NULL CHECK (gonderen_alan_adi ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  alan text NOT NULL CHECK (alan IN ('Hasar Dosya No', 'Yat Adı', 'Olay Tarihi', 'Olay Yeri', 'Sigortalı', 'Telefon', 'E-posta', 'Olay Açıklaması', 'Poliçe No')),
  desen text NOT NULL,
  aktif boolean NOT NULL DEFAULT true,
  tanimlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gonderen_alan_adi, alan)
);
CREATE TABLE ihbar_taslagi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gelen_eposta_ref uuid NOT NULL UNIQUE REFERENCES gelen_eposta (kimlik),
  gonderen_alan_adi text NOT NULL,
  alanlar jsonb NOT NULL,
  eksik_alanlar text[] NOT NULL DEFAULT '{}',
  durum text NOT NULL DEFAULT 'Taslak' CHECK (durum IN ('Taslak', 'İhbara Dönüştü', 'Kapatıldı')),
  talep_ref uuid REFERENCES talep (kimlik),
  isleyen_ref text REFERENCES kullanici_hesabi (kimlik),
  islem_zamani timestamptz,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT ihbar_taslagi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'))
);
CREATE TRIGGER eposta_sablon_kurali_iz AFTER UPDATE OR DELETE ON eposta_sablon_kurali FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER ihbar_taslagi_iz AFTER UPDATE OR DELETE ON ihbar_taslagi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON eposta_sablon_kurali, ihbar_taslagi TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'ihbar_taslagi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'Operasyon Müdürü', d.gecis, false, false, NULL, NULL
FROM (VALUES ('Taslak', 'Sigorta bildirim e-postasından ayrıştırılan dosya açılış taslağı; ihbar kaydı bekleniyor.', 'Kurala uyan sigorta e-postası gelince', 'İhbar açılınca İhbara Dönüştü; mükerrer veya ihbar değilse Kapatıldı', ARRAY['İhbara Dönüştü', 'Kapatıldı']::text[]),
             ('İhbara Dönüştü', 'Taslaktan ihbar kaydı açıldı.', 'Dosya Sorumlusu ihbarı kaydedince', 'Son durum', '{}'::text[]),
             ('Kapatıldı', 'Kayıt yetkili kişi tarafından kapatıldı; yeni işlem yapılmaz.', 'Gerekçeyle kapatılınca', 'Son durum', '{}'::text[])) d(durum, anlam, giris, cikis, gecis);
