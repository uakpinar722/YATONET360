-- SYH-1A (CEO 15.12.2026): seyahat ve özel araçta km kendi sunucumuzdaki rota hizmetiyle, köprü/tünel/otoyol geçiş ücreti tarifeden hesaplanır.
-- Tarifeyi İdari İşler resmî kaynaktan (KGM ve işletmeci tarifeleri) girer; köprü ve tünel tek nokta, otoyol kesimi giriş ve çıkış noktasıyla tanımlanır. Ücret otomobil (1. sınıf) içindir.
CREATE TABLE gecis_ucreti (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad text NOT NULL,
  tur text NOT NULL CHECK (tur IN ('Köprü', 'Tünel', 'Otoyol Kesimi')),
  giris_yeri text NOT NULL, giris_enlem numeric(9,6) NOT NULL, giris_boylam numeric(9,6) NOT NULL,
  cikis_yeri text, cikis_enlem numeric(9,6), cikis_boylam numeric(9,6),
  ucret_tl numeric(12,2) NOT NULL CHECK (ucret_tl >= 0),
  yururluk date NOT NULL,
  tarife_kaynagi text NOT NULL,
  aktif boolean NOT NULL DEFAULT true,
  guncelleyen_ref text REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK (tur <> 'Otoyol Kesimi' OR (cikis_enlem IS NOT NULL AND cikis_boylam IS NOT NULL AND cikis_yeri IS NOT NULL))
);
GRANT SELECT, INSERT, UPDATE ON gecis_ucreti TO yatonet_uygulama;
CREATE TRIGGER gecis_ucreti_iz AFTER UPDATE OR DELETE ON gecis_ucreti FOR EACH ROW EXECUTE FUNCTION kayit_iz();
ALTER TABLE seyahat_talebi ADD COLUMN gecis_tl numeric(12,2);
ALTER TABLE ozel_arac_onayi ADD COLUMN mesafe_km numeric(8,1), ADD COLUMN gecis_tl numeric(12,2);
