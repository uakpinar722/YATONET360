-- SEY-1 (CEO 09.12.2026): personel seyahat talebi ve rezervasyon takibi.
-- Personel talep açar; birim amiri (yurt dışında ayrıca GMY) onaylar; İdari İşler rezervasyonu yapıp belgesini yükler;
-- yolculuktan sonra masraf fişleri talebe bağlanır, tahmini ile gerçekleşen karşılaştırılır.
-- Ortak durum adı (Onayda, İptal, Tamamlandı vb.) sözlükteki mevcut iş anlamını kullanır (ortak ad tek anlamlı).
CREATE TABLE seyahat_talebi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  talep_no text NOT NULL UNIQUE,
  personel_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  dosya_ref uuid REFERENCES dosya (kimlik),
  yurt_disi boolean NOT NULL DEFAULT false,
  cikis text NOT NULL,
  varis text NOT NULL,
  gidis_tarihi date NOT NULL,
  donus_tarihi date NOT NULL,
  mesafe_km numeric(8, 1),
  ulasim_turu text NOT NULL CHECK (ulasim_turu IN ('Uçak (Ekonomi)', 'Karayolu (Otobüs)', 'Tren', 'Araç Kiralama', 'Özel Araç', 'Deniz Yolu', 'Gerekmez')),
  konaklama_gece integer NOT NULL DEFAULT 0 CHECK (konaklama_gece >= 0),
  gerekce text NOT NULL,
  tahmini_eur numeric(12, 2) NOT NULL DEFAULT 0,
  durum text NOT NULL DEFAULT 'Onayda' CHECK (durum IN ('Onayda', 'Rezervasyonda', 'Rezerve Edildi', 'Tamamlandı', 'Reddedildi', 'İptal')),
  iptal_gerekcesi text,
  gerceklesen_eur numeric(12, 2),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  guncelleme_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK (donus_tarihi >= gidis_tarihi)
);
CREATE INDEX seyahat_talebi_personel ON seyahat_talebi (personel_ref, gidis_tarihi DESC);

CREATE TABLE seyahat_rezervasyonu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  talep_ref uuid NOT NULL REFERENCES seyahat_talebi (kimlik),
  tur text NOT NULL CHECK (tur IN ('Ulaşım', 'Konaklama', 'Araç Kiralama')),
  saglayici text NOT NULL,
  rezervasyon_no text NOT NULL,
  baslangic timestamptz NOT NULL,
  bitis timestamptz,
  tutar_eur numeric(12, 2) NOT NULL CHECK (tutar_eur >= 0),
  belge_ref uuid REFERENCES belge (kimlik),
  durum text NOT NULL DEFAULT 'Geçerli' CHECK (durum IN ('Geçerli', 'Değiştirildi', 'İptal')),
  degisiklik_gerekcesi text,
  onceki_ref uuid REFERENCES seyahat_rezervasyonu (kimlik),
  kaydeden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  guncelleme_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX seyahat_rezervasyonu_talep ON seyahat_rezervasyonu (talep_ref);

CREATE TABLE seyahat_masrafi (
  talep_ref uuid NOT NULL REFERENCES seyahat_talebi (kimlik),
  masraf_ref uuid NOT NULL REFERENCES personel_masraf_fisi (kimlik) UNIQUE,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (talep_ref, masraf_ref)
);

CREATE TRIGGER seyahat_talebi_iz AFTER UPDATE OR DELETE ON seyahat_talebi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER seyahat_rezervasyonu_iz AFTER UPDATE OR DELETE ON seyahat_rezervasyonu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER seyahat_masrafi_iz AFTER UPDATE OR DELETE ON seyahat_masrafi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON seyahat_talebi, seyahat_rezervasyonu TO yatonet_uygulama;
GRANT SELECT, INSERT ON seyahat_masrafi TO yatonet_uygulama;

INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'seyahat_talebi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, d.aciklama, false, NULL, NULL
FROM (VALUES
  ('Onayda', 'Seyahat talebi birim amirinin (yurt dışında ayrıca GMY) onayında.', 'Personel talebi gönderince', 'Onaylanınca Rezervasyonda, reddedilince Reddedildi, personel vazgeçerse İptal', 'Birim Amiri', ARRAY['Rezervasyonda', 'Reddedildi', 'İptal']::text[], false),
  ('Rezervasyonda', 'Talep onaylandı; İdari İşler rezervasyonu yapıyor.', 'Son onay verilince', 'İdari İşler rezervasyonları tamamlayınca Rezerve Edildi; personel vazgeçerse İptal', 'İdari İşler Sorumlusu', ARRAY['Rezerve Edildi', 'İptal']::text[], false),
  ('Rezerve Edildi', 'Rezervasyonlar yapıldı ve personele bildirildi.', 'İdari İşler rezervasyonu tamamlayınca', 'Dönüşten sonra personel tamamlayınca Tamamlandı; vazgeçilirse İptal', 'İdari İşler Sorumlusu', ARRAY['Tamamlandı', 'İptal']::text[], false),
  ('Tamamlandı', 'Yolculuk yapıldı; masraflar bağlandı ve gerçekleşen tutar hesaplandı.', 'Personel dönüşten sonra tamamlayınca', 'Son durum', 'Personel', ARRAY[]::text[], false),
  ('Reddedildi', 'Seyahat talebi onaylanmadı.', 'Onay makamı reddedince', 'Son durum', 'Birim Amiri', ARRAY[]::text[], true),
  ('İptal', 'Seyahatten vazgeçildi; varsa rezervasyonların iptali İdari İşlere görev olarak düştü.', 'Personel yolculuktan önce vazgeçince', 'Son durum', 'Personel', ARRAY[]::text[], true)
) d(durum, anlam, giris, cikis, rol, gecis, aciklama)
ON CONFLICT DO NOTHING;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'seyahat_rezervasyonu', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, 'İdari İşler Sorumlusu', d.gecis, d.aciklama, false, NULL, NULL
FROM (VALUES
  ('Geçerli', 'Rezervasyon geçerli; belgesi kayıtta.', 'İdari İşler rezervasyonu kaydedince', 'Değiştirilirse Değiştirildi, iptal edilirse İptal', ARRAY['Değiştirildi', 'İptal']::text[], false),
  ('Değiştirildi', 'Rezervasyonun yerine yenisi kaydedildi.', 'Değişiklik kaydedilince', 'Son durum', ARRAY[]::text[], true),
  ('İptal', 'Rezervasyon sağlayıcıda iptal edildi.', 'İptal kaydedilince', 'Son durum', ARRAY[]::text[], true)
) d(durum, anlam, giris, cikis, gecis, aciklama)
ON CONFLICT DO NOTHING;
