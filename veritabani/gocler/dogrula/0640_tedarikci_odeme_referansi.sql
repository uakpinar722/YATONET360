SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'tedarikci_faturasi' AND column_name = 'banka_referansi') AS tamam, 'DNT-157: tedarikçi ödemesi banka referansı' AS ad;
