-- DNT-23 (0663) geri dönüş: hakedişin fatura PDF bağı kaldırılır. Belgenin kendisi iş emrinde (belge tablosunda) kalır; yalnız hakedişle bağ düşer.
ALTER TABLE hakedis DROP COLUMN IF EXISTS firma_fatura_belge_ref;
