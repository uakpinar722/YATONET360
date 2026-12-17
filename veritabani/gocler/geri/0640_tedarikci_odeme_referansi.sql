-- 0640 geri dönüş.
DROP INDEX IF EXISTS tedarikci_faturasi_banka_referansi;
ALTER TABLE tedarikci_faturasi DROP COLUMN IF EXISTS banka_referansi;
