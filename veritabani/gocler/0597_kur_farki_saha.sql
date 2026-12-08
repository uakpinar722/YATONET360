-- YG-766: sigorta faturasının kur farkı faturası (muhasebe hizmeti düzenler; muhasebe programından döner veya Ticari Sorumlu girer); RP-TIC-001'de gösterilir.
CREATE TABLE kur_farki_faturasi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fatura_ref uuid NOT NULL REFERENCES musteri_faturasi (kimlik),
  fatura_no text NOT NULL UNIQUE,
  fatura_tarihi date NOT NULL,
  tutar_tl numeric(14,2) NOT NULL,
  tutar_eur numeric(14,2),
  belge_ref uuid REFERENCES belge (kimlik),
  kaynak text NOT NULL CHECK (kaynak IN ('Muhasebe Programı', 'Elle')),
  giren_ref text REFERENCES kullanici_hesabi (kimlik),
  zaman timestamptz NOT NULL DEFAULT now()
);
-- YG-1609: TPL-01 Günlük Saha Koordinasyonu kaydı (Saha Sorumlusu düzenler; atanmamışsa Dosya Sorumlusu). Dosya başına günde bir kayıt.
CREATE TABLE saha_koordinasyon_kaydi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  tarih date NOT NULL,
  katilimcilar text NOT NULL,
  gunun_isleri text NOT NULL,
  riskler text,
  kararlar text,
  duzenleyen_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dosya_ref, tarih)
);
CREATE TRIGGER kur_farki_faturasi_iz AFTER UPDATE OR DELETE ON kur_farki_faturasi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER saha_koordinasyon_kaydi_iz AFTER UPDATE OR DELETE ON saha_koordinasyon_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON kur_farki_faturasi TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE ON saha_koordinasyon_kaydi TO yatonet_uygulama;
