-- MC-9 (muhasebeci görüşü, CEO 17.12.2026): yurt dışında yerleşik firmadan Türkiye'de yararlanılan hizmet alınınca sorumlu sıfatıyla KDV (2 No.lu KDV) doğar.
ALTER TABLE kurulus ADD COLUMN yurt_disi_firma boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN kurulus.yurt_disi_firma IS 'Firma yurt dışında yerleşik; Türkiye''deki işte hakedişi KDV-2 beyanı gerektirir (MC-9).';
