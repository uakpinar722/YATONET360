-- CEO 11.12.2026: vekâlet nedenine 'Diğer' eklendi; Diğer seçilince elle yazılan gerekçe zorunludur.
ALTER TABLE vekalet ADD COLUMN neden_aciklamasi text;
ALTER TABLE vekalet DROP CONSTRAINT IF EXISTS vekalet_vekalet_nedeni_check;
ALTER TABLE vekalet ADD CONSTRAINT vekalet_vekalet_nedeni_check CHECK (vekalet_nedeni IN ('İzin', 'Hastalık', 'Görev değişikliği', 'Ayrılık', 'Ulaşım veya olağanüstü durum', 'Diğer'));
ALTER TABLE vekalet ADD CONSTRAINT vekalet_diger_gerekce CHECK (vekalet_nedeni <> 'Diğer' OR length(trim(coalesce(neden_aciklamasi, ''))) >= 5);
