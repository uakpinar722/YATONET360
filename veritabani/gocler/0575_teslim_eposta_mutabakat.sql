-- YG-443: sigortalı dosyada teslim onayı Ek-2/Ek-3 onay yetkilisinin kurumsal e-postasıyla verilebilir; e-posta kaydı bağlanır.
ALTER TABLE teslim_kaydi DROP CONSTRAINT teslim_kaydi_alici_turu_check;
ALTER TABLE teslim_kaydi ADD CONSTRAINT teslim_kaydi_alici_turu_check CHECK (alici_turu IN ('Yat Sahibi', 'Yetkili Temsilci', 'Marina veya Tersane', 'Sigorta Şirketi'));
ALTER TABLE teslim_kaydi ADD COLUMN kurumsal_eposta_ref uuid REFERENCES gelen_eposta (kimlik);
GRANT UPDATE (kurumsal_eposta_ref) ON teslim_kaydi TO yatonet_uygulama;

-- YG-917: ön muhasebe aylık mutabakatı (banka, kasa ve cari); fark varsa sınıflandırılır. Resmî defter değildir.
CREATE TABLE aylik_mutabakat (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donem text NOT NULL CHECK (donem ~ '^\d{4}-\d{2}$'),
  hesap_turu text NOT NULL CHECK (hesap_turu IN ('Banka', 'Kasa', 'Cari')),
  hesap_anahtari text NOT NULL,
  sistem_bakiye numeric(14,2) NOT NULL,
  karsi_bakiye numeric(14,2) NOT NULL,
  fark_sinifi text CHECK (fark_sinifi IN ('Zamanlama Farkı', 'Kayıt Hatası', 'Banka Masrafı', 'Kur Farkı', 'Diğer')),
  aciklama text,
  hazirlayan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  tamamlanma_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK (sistem_bakiye = karsi_bakiye OR fark_sinifi IS NOT NULL),
  UNIQUE (donem, hesap_turu, hesap_anahtari)
);
CREATE TRIGGER aylik_mutabakat_iz AFTER UPDATE OR DELETE ON aylik_mutabakat FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON aylik_mutabakat TO yatonet_uygulama;
