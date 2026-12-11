-- 0616 geri dönüş (Diğer kayıtlar varsa geri dönüş yapılmaz; önce kayıtların nedeni düzeltilir).
ALTER TABLE vekalet DROP CONSTRAINT IF EXISTS vekalet_diger_gerekce;
ALTER TABLE vekalet DROP CONSTRAINT IF EXISTS vekalet_vekalet_nedeni_check;
ALTER TABLE vekalet ADD CONSTRAINT vekalet_vekalet_nedeni_check CHECK (vekalet_nedeni IN ('İzin', 'Hastalık', 'Görev değişikliği', 'Ayrılık', 'Ulaşım veya olağanüstü durum'));
ALTER TABLE vekalet DROP COLUMN IF EXISTS neden_aciklamasi;
