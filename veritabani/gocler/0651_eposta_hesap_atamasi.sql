-- YG-3045 (ORG R01 e-posta, CEO 19.12.2026; KAT-4, CEO 21.12.2026): kurumsal e-posta hesapları numaralı açılır (lgm1@ …); kullanan personele ad.soyad@ takma adı
-- ve görünen ad atanır, gönderim takma addan yapılır; ayrılınca takma ad kaldırılır, hesap yeni kişiye geçer. Devirden önce kutu arşivlenip boşaltılır (teyit zorunlu).
-- Hesap–kişi atama geçmişi başlangıç ve bitişiyle tutulur; bir hesabın bir zamandaki kaydı bu tablodan kişiye bağlanır. Kişi kartındaki iş e-postası, kişinin
-- Aktif atamasındaki takma addır; kişisel e-posta kullanıcı hesabındaki adres olarak ayrı kalır.
CREATE TABLE eposta_hesap_atamasi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hesap text NOT NULL CHECK (hesap ~ '^lgm[0-9]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  personel_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  takma_ad text NOT NULL CHECK (takma_ad ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  gorunen_ad text NOT NULL CHECK (length(btrim(gorunen_ad)) > 0),
  baslangic date NOT NULL DEFAULT current_date,
  bitis date CHECK (bitis IS NULL OR bitis >= baslangic),
  durum text NOT NULL DEFAULT 'Aktif' CHECK (durum IN ('Aktif', 'Sona Erdi')),
  arsiv_teyidi_zamani timestamptz,
  atayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  bitiren_ref text REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK ((durum = 'Aktif') = (bitis IS NULL)),
  CHECK (durum = 'Aktif' OR arsiv_teyidi_zamani IS NOT NULL)
);
CREATE UNIQUE INDEX eposta_hesap_atamasi_hesap_aktif ON eposta_hesap_atamasi (lower(hesap)) WHERE durum = 'Aktif';
CREATE UNIQUE INDEX eposta_hesap_atamasi_kisi_aktif ON eposta_hesap_atamasi (personel_ref) WHERE durum = 'Aktif';
CREATE UNIQUE INDEX eposta_hesap_atamasi_takma_aktif ON eposta_hesap_atamasi (lower(takma_ad)) WHERE durum = 'Aktif';
CREATE INDEX eposta_hesap_atamasi_gecmis ON eposta_hesap_atamasi (lower(hesap), baslangic);
GRANT SELECT, INSERT, UPDATE ON eposta_hesap_atamasi TO yatonet_uygulama;
CREATE TRIGGER eposta_hesap_atamasi_iz AFTER UPDATE OR DELETE ON eposta_hesap_atamasi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- Durum sözlüğü (YG-1365).
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT d.tur, d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, false, false, NULL, NULL
FROM (VALUES ('eposta_hesap_atamasi', 'Aktif', 'Numaralı e-posta hesabı bu personelde; gönderim takma addan yapılır.', 'Bilgi İşlem Uzmanı hesabı personele atayınca', 'Bilgi İşlem Uzmanı kutuyu arşivleyip atamayı sonlandırınca', 'Bilgi İşlem Uzmanı', ARRAY['Sona Erdi']::text[]),
             ('eposta_hesap_atamasi', 'Sona Erdi', 'Takma ad kaldırıldı, kutu arşivlenip boşaltıldı; hesap yeni kişiye atanabilir.', 'Bilgi İşlem Uzmanı arşiv teyidiyle atamayı sonlandırınca', 'Yok', 'Bilgi İşlem Uzmanı', '{}'::text[])) d(tur, durum, anlam, giris, cikis, rol, gecis)
ON CONFLICT DO NOTHING;
