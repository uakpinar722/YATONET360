-- F3 (CEO 26.12.2026, F3-A): dosya ekibi tek ekranda atanır. Operasyon Müdürü (veya atama yetkisi olan kişi) Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür
-- ve Teknik Uzmanı tek formda seçer. Önerenin kendi yetkisiyle yapamadığı atama varsa (kimse kendini atayamaz; izin yoksa izin sahibi makam) bütün öneri
-- tek bir onay kartıyla makama gider (makam mevcut kuraldan çıkar: makam.ts zinciriDuzelt); onaylanınca dört atama birlikte kesinleşir.
-- Bu tablo önerinin satırlarını (rol, kişi, önerenin doğrudan yetkisi var mı), durumunu ve onay kartını tutar. Eski tek tek atama yolu (POST /dosya/:id/ekip) aynen sürer.
CREATE TABLE dosya_ekip_onerisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  oneren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  satirlar jsonb NOT NULL CHECK (jsonb_typeof(satirlar) = 'array' AND jsonb_array_length(satirlar) >= 1),
  talimat text,
  durum text NOT NULL DEFAULT 'Bekliyor' CHECK (durum IN ('Bekliyor', 'İade Edildi', 'Onaylandı', 'Reddedildi', 'Yerine Geçti')),
  kart_ref uuid REFERENCES is_karti (kimlik),
  karar_veren_ref text REFERENCES kullanici_hesabi (kimlik),
  karar_zamani timestamptz,
  olusturma_zamani timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dosya_ekip_onerisi_dosya ON dosya_ekip_onerisi (dosya_ref, durum); -- DNT-8: ana kayda bağlanan yabancı anahtar indekslidir
CREATE INDEX dosya_ekip_onerisi_kart ON dosya_ekip_onerisi (kart_ref);
COMMENT ON TABLE dosya_ekip_onerisi IS 'F3 (0677): tek ekranda dosya ekibi önerisi (Dosya Sorumlusu, Operasyon Müdürü, Teknik Müdür, Teknik Uzman); önerenin yapamadığı atama varsa tek onay kartıyla kesinleşir.';
GRANT SELECT, INSERT, UPDATE ON dosya_ekip_onerisi TO yatonet_uygulama;
CREATE TRIGGER dosya_ekip_onerisi_iz AFTER UPDATE OR DELETE ON dosya_ekip_onerisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- Durum sözlüğü (YG-1365): önerinin beş durumu tanımlanır; aynı durum adı her kayıt türünde aynı anlamı taşır (mevcut anlam alınır).
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT d.tur, d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, d.aciklama, false, d.bildirim, NULL
FROM (VALUES ('dosya_ekip_onerisi', 'Bekliyor', 'Kayıt yetkili makamın kararını bekliyor.', 'Ekibi Ata denince önerenin kendi yetkisiyle yapamadığı atama varsa', 'Makam onaylarsa Onaylandı, reddederse Reddedildi, gerekçeyle iade ederse İade Edildi', 'Operasyon Müdürü', ARRAY['Onaylandı', 'Reddedildi', 'İade Edildi']::text[], false, 'Onay makamına Dosya Ekibi Onayı kartı'),
             ('dosya_ekip_onerisi', 'İade Edildi', 'Kayıt gerekçeyle düzeltme için geri gönderildi.', 'Onay makamı gerekçeyle iade edince', 'Öneren yeni öneri gönderince Yerine Geçti', 'Operasyon Müdürü', ARRAY['Yerine Geçti', 'Reddedildi']::text[], true, 'Önerene iade bildirimi'),
             ('dosya_ekip_onerisi', 'Onaylandı', 'Kayıt onaylandı.', 'Onay makamı onaylayınca; dört atama birlikte yazılır', 'Son durum; değişmez', 'Teknik ve Operasyon Direktörü', '{}'::text[], false, 'Atanan kişilere Dosyaya Atandınız bildirimi'),
             ('dosya_ekip_onerisi', 'Reddedildi', 'Kayıt reddedildi.', 'Onay makamı reddedince veya öneren iade edilen öneriyi geri çekince', 'Son durum; değişmez', 'Teknik ve Operasyon Direktörü', '{}'::text[], false, 'Operasyon Müdürüne yeniden Dosya Ekibini Ata kartı'),
             ('dosya_ekip_onerisi', 'Yerine Geçti', 'Kayıt yeni sürümle değiştirildi; geçerliliğini yitirdi.', 'İade edilen önerinin yerine yeni öneri gönderilince', 'Son durum; değişmez', 'Operasyon Müdürü', '{}'::text[], false, NULL)) d(tur, durum, anlam, giris, cikis, rol, gecis, aciklama, bildirim)
ON CONFLICT DO NOTHING;
