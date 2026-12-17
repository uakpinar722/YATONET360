-- DNT-157: tedarikçi ödemesi de banka işlem referansıyla kaydedilir; referans firma ve tedarikçi ödemelerinde birlikte tekildir (mükerrer ödeme denetimi).
ALTER TABLE tedarikci_faturasi ADD COLUMN banka_referansi text;
CREATE UNIQUE INDEX tedarikci_faturasi_banka_referansi ON tedarikci_faturasi (banka_referansi) WHERE banka_referansi IS NOT NULL;
