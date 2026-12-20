-- EKS9-T6 (CEO 21.12.2026, R01): branş yetkinliğini Paydaş Yönetimi Uzmanı önerir, Strateji ve Paydaş İlişkileri Direktörü onaylar.
-- Öneri, onay kartı karara bağlanana kadar burada tutulur; Onayla ile brans_yetkinligi satırı yazılır (YG-308 ölçüt tavanı onayda yeniden denetlenir).
CREATE TABLE brans_yetkinlik_onerisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kurulus_ref uuid NOT NULL REFERENCES kurulus (kimlik),
  ana_brans text NOT NULL,
  kapsama text NOT NULL DEFAULT 'Bölge' CHECK (kapsama IN ('Bölge', 'Komşu', 'Mobil Ekip', 'Ulusal')),
  bolge text,
  yetkinlik_seviyesi text CHECK (yetkinlik_seviyesi IN ('Y1', 'Y2', 'Y3', 'Y4')),
  deneyim_yili integer CHECK (deneyim_yili >= 0),
  belgeli_usta boolean NOT NULL DEFAULT false,
  uretici_klas_yetkisi boolean NOT NULL DEFAULT false,
  muhendislik_kapasitesi boolean NOT NULL DEFAULT false,
  kisit_istisna text,
  durum text NOT NULL DEFAULT 'Onayda' CHECK (durum IN ('Onayda', 'İade Edildi', 'Onaylandı', 'Reddedildi')),
  hazirlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  karar_veren_ref text REFERENCES kullanici_hesabi (kimlik),
  karar_zamani timestamptz,
  olusturma_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX brans_yetkinlik_onerisi_kurulus ON brans_yetkinlik_onerisi (kurulus_ref, durum);
GRANT SELECT, INSERT, UPDATE ON brans_yetkinlik_onerisi TO yatonet_uygulama;
CREATE TRIGGER brans_yetkinlik_onerisi_iz AFTER UPDATE OR DELETE ON brans_yetkinlik_onerisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- Durum sözlüğü (YG-1365): önerinin dört durumu tanımlanır; aynı durum adı her kayıt türünde aynı anlamı taşır.
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT d.tur, d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, false, false, NULL, NULL
FROM (VALUES ('brans_yetkinlik_onerisi', 'Onayda', 'Branş yetkinliği önerisi Strateji ve Paydaş İlişkileri Direktörünün onayında.', 'Paydaş Yönetimi Uzmanı Onaya Gönder deyince', 'Direktör karar verince', 'Strateji ve Paydaş İlişkileri Direktörü', ARRAY['Onaylandı', 'Reddedildi', 'İade Edildi']::text[]),
             ('brans_yetkinlik_onerisi', 'İade Edildi', 'Öneri gerekçeyle Uzmana iade edildi.', 'Direktör gerekçeyle iade edince', 'Yok', 'Strateji ve Paydaş İlişkileri Direktörü', '{}'::text[]),
             ('brans_yetkinlik_onerisi', 'Onaylandı', 'Öneri onaylandı; branş yetkinliği firma siciline yazıldı.', 'Direktör onaylayınca', 'Yok', 'Strateji ve Paydaş İlişkileri Direktörü', '{}'::text[]),
             ('brans_yetkinlik_onerisi', 'Reddedildi', 'Öneri reddedildi; yetkinlik yazılmadı.', 'Direktör reddedince', 'Yok', 'Strateji ve Paydaş İlişkileri Direktörü', '{}'::text[])) d(tur, durum, anlam, giris, cikis, rol, gecis)
ON CONFLICT DO NOTHING;
