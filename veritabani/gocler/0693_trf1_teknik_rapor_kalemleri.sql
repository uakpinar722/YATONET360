-- TRF-1 (CEO 29.12.2026): firmanın Teknik Rapor kalemleri ile Fiyat Teklifi kalemleri birbirinden bağımsız seçilir (ör. raporda 8, teklifte 23 kalem).
-- Fiyat Teklifi kalemleri bugünkü gibi paketin kapsam cetveli satırları (kapsam_satiri) ve firma fiyat kalemleridir (firma_fiyat_kalemi); LGM kontrolü, ortak onay,
-- LGM teklifi, revize ve bant denetimleri bunları kullanır. Teknik Rapor kalemleri (fiyatsız, miktarlı) bu yeni tabloda firma teknik raporuna bağlı tutulur.
CREATE TABLE firma_teknik_raporu_kalemi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rapor_ref uuid NOT NULL REFERENCES firma_teknik_raporu (kimlik),
  sira integer NOT NULL CHECK (sira >= 1),
  kartela_kodu text,
  aciklama text NOT NULL CHECK (length(trim(aciklama)) >= 1),
  birim text NOT NULL,
  miktar numeric(14,3) NOT NULL CHECK (miktar > 0),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik')),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rapor_ref, sira)
);
COMMENT ON TABLE firma_teknik_raporu_kalemi IS 'TRF-1 (0693): firma Teknik Raporunun işlem kalemleri (fiyatsız); Fiyat Teklifi kalemlerinden bağımsız';
COMMENT ON COLUMN firma_teknik_raporu_kalemi.bilgi_sinifi IS 'YG1177-SINIF: firma teknik raporu içeriği; Kamuya Açık olamaz';
GRANT SELECT, INSERT, UPDATE, DELETE ON firma_teknik_raporu_kalemi TO yatonet_uygulama;
CREATE TRIGGER firma_teknik_raporu_kalemi_iz AFTER UPDATE OR DELETE ON firma_teknik_raporu_kalemi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
-- Var olan paketler: Teknik Rapor kalemleri bugünkü (ortak) kalemlerin kopyasıdır; Fiyat Teklifi kalemleri olduğu gibi kalır (veri kaybı yok).
INSERT INTO firma_teknik_raporu_kalemi (rapor_ref, sira, kartela_kodu, aciklama, birim, miktar)
SELECT p.firma_raporu_ref, row_number() OVER (PARTITION BY p.firma_raporu_ref ORDER BY s.satir_kodu), s.kartela_kodu, s.aciklama, s.birim, s.miktar
FROM kesif_paketi p JOIN kapsam_satiri s ON s.cetvel_ref = p.cetvel_ref
WHERE p.kimlik = (SELECT x.kimlik FROM kesif_paketi x WHERE x.firma_raporu_ref = p.firma_raporu_ref ORDER BY x.surum DESC LIMIT 1) AND s.miktar > 0
ON CONFLICT DO NOTHING;
