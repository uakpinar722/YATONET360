-- F2a (CEO 25.12.2026): keşif paketi. Firma keşif iş emrinin Rapor adımında Teknik Servis Raporunu ve Fiyat Teklifini birlikte gönderir
-- (kalemler LGM fiyat kartelasından veya "Diğer" ile kartela dışından). Paket gelince firma teknik raporu, kapsam cetveli (Onayda), kapsam satırları,
-- firma fiyat teklifi ve kalemleri tek işlemde oluşur; bu tablo paketin sürümünü, LGM kontrolünü ve Operasyon Müdürü ile Teknik Müdürün ortak onayını tutar.
-- Ortak onay tamamlanınca LGM Teknik Raporu, kalite planı ve LGM fiyat teklifi kendiliğinden oluşur; bağları burada saklanır. Firma iade edilen paketi yeni sürümle gönderir.
CREATE TABLE kesif_paketi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  is_emri_ref uuid NOT NULL REFERENCES is_emri (kimlik),
  kurulus_ref uuid NOT NULL REFERENCES kurulus (kimlik),
  surum integer NOT NULL CHECK (surum >= 1),
  durum text NOT NULL DEFAULT 'Kontrolde' CHECK (durum IN ('Kontrolde', 'İade Edildi', 'Onaylandı', 'Yerine Geçti')),
  firma_raporu_ref uuid NOT NULL REFERENCES firma_teknik_raporu (kimlik),
  cetvel_ref uuid NOT NULL REFERENCES kapsam_cetveli (kimlik),
  firma_teklifi_ref uuid NOT NULL REFERENCES firma_fiyat_teklifi (kimlik),
  kabul_sinifi text CHECK (kabul_sinifi IN ('A', 'B', 'C', 'D')),
  om_onay_ref text REFERENCES kullanici_hesabi (kimlik),
  om_onay_zamani timestamptz,
  tm_onay_ref text REFERENCES kullanici_hesabi (kimlik),
  tm_onay_zamani timestamptz,
  iade_gerekcesi text,
  iade_eden_ref text REFERENCES kullanici_hesabi (kimlik),
  iade_zamani timestamptz,
  teknik_rapor_ref uuid REFERENCES teknik_rapor (kimlik),
  kalite_plani_ref uuid REFERENCES kalite_plani (kimlik),
  fiyat_teklifi_ref uuid REFERENCES fiyat_teklifi (kimlik),
  giren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  onay_zamani timestamptz,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  UNIQUE (is_emri_ref, surum),
  CHECK (durum <> 'İade Edildi' OR (iade_gerekcesi IS NOT NULL AND iade_eden_ref IS NOT NULL AND iade_zamani IS NOT NULL))
);
CREATE INDEX kesif_paketi_dosya ON kesif_paketi (dosya_ref, durum);
CREATE INDEX kesif_paketi_kurulus ON kesif_paketi (kurulus_ref); -- DNT-8: ana kayda bağlanan yabancı anahtar indekslidir
CREATE INDEX kesif_paketi_teklif ON kesif_paketi (fiyat_teklifi_ref);
COMMENT ON TABLE kesif_paketi IS 'F2a (0673): firmanın keşif raporu ve fiyat teklifi paketi; LGM kontrolü, Operasyon Müdürü ve Teknik Müdür ortak onayı, onay sonrası oluşan kayıtların bağları.';
GRANT SELECT, INSERT, UPDATE ON kesif_paketi TO yatonet_uygulama;
CREATE TRIGGER kesif_paketi_iz AFTER UPDATE OR DELETE ON kesif_paketi FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- Durum sözlüğü (YG-1365): paketin dört durumu tanımlanır; aynı durum adı her kayıt türünde aynı anlamı taşır.
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT d.tur, d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, d.aciklama, false, d.bildirim, NULL
FROM (VALUES ('kesif_paketi', 'Kontrolde', 'Kayıt yetkili kişinin kontrolünde; sonuç bekleniyor.', 'Firma Raporu ve Teklifi Gönder deyince (iade sonrası yeni sürümle de)', 'Operasyon Müdürü ve Teknik Müdür ikisi de onaylayınca Onaylandı; biri gerekçeyle iade ederse İade Edildi', 'Operasyon Müdürü', ARRAY['Onaylandı', 'İade Edildi']::text[], false, 'Dosyanın Operasyon Müdürü ve Teknik Müdürüne Keşif Paketi Kontrolü kartı'),
             ('kesif_paketi', 'İade Edildi', 'Kayıt gerekçeyle düzeltme için geri gönderildi.', 'Operasyon Müdürü veya Teknik Müdür gerekçeyle Firmaya İade Et deyince', 'Firma paketi düzeltip yeniden gönderince Yerine Geçti (yeni sürüm Kontrolde)', 'Operasyon Müdürü', ARRAY['Yerine Geçti']::text[], true, 'Firmaya iade bildirimi'),
             ('kesif_paketi', 'Onaylandı', 'Kayıt onaylandı.', 'Operasyon Müdürü ve Teknik Müdürün ikisi de onaylayınca', 'Son durum; değişmez', 'Teknik Müdür', '{}'::text[], false, 'Muhasebe ve Finans Uzmanına teklif, firmaya sonuç bildirimi'),
             ('kesif_paketi', 'Yerine Geçti', 'Kayıt yeni sürümle değiştirildi; geçerliliğini yitirdi.', 'İade edilen paketin yeni sürümü gönderilince', 'Son durum; değişmez', 'Operasyon Müdürü', '{}'::text[], false, NULL)) d(tur, durum, anlam, giris, cikis, rol, gecis, aciklama, bildirim)
ON CONFLICT DO NOTHING;
