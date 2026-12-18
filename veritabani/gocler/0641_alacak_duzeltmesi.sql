-- DNT-Ö5 (CEO 18.12.2026): kabul edilen fatura itirazı ve onaylı Alacak Silme kararı faturanın açık bakiyesinden düşülür; açık tutar tek sütundan okunur.
-- Düzeltme belgesi (iade faturası, değersiz/şüpheli alacak kaydı) muhasebeciden alınır; Muhasebe ve Finans Müdürü belge no ve tarihini girer.
ALTER TABLE musteri_faturasi ADD COLUMN dusulen_eur numeric(14,2) NOT NULL DEFAULT 0 CHECK (dusulen_eur >= 0);
ALTER TABLE musteri_faturasi ADD COLUMN acik_eur numeric(14,2) GENERATED ALWAYS AS (toplam_eur - tahsil_edilen_eur - dusulen_eur) STORED;
CREATE TABLE alacak_duzeltmesi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), fatura_ref uuid NOT NULL REFERENCES musteri_faturasi (kimlik),
  kaynak_turu text NOT NULL CHECK (kaynak_turu IN ('Fatura İtirazı', 'Hukuk Kararı')), kaynak_ref uuid NOT NULL,
  tutar_eur numeric(14,2) NOT NULL CHECK (tutar_eur >= 0), bakiyeden_dusulur boolean NOT NULL,
  belge_turu text NOT NULL CHECK (belge_turu IN ('İade Faturası', 'Değersiz Alacak Kaydı', 'Şüpheli Alacak Karşılığı')),
  belge_no text, belge_tarihi date, giren_ref text REFERENCES kullanici_hesabi (kimlik),
  durum text NOT NULL DEFAULT 'Belge Bekleniyor' CHECK (durum IN ('Belge Bekleniyor', 'Tamamlandı')),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(), UNIQUE (kaynak_turu, kaynak_ref)
);
CREATE INDEX alacak_duzeltmesi_fatura ON alacak_duzeltmesi (fatura_ref);
GRANT SELECT, INSERT, UPDATE ON alacak_duzeltmesi TO yatonet_uygulama;
CREATE TRIGGER alacak_duzeltmesi_iz AFTER UPDATE OR DELETE ON alacak_duzeltmesi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
