-- SÜ-2 (V-1301): Ek Fiyat Teklifi süreye etkisini gün olarak taşır; onaylanınca kesin teslim tarihi ve yürüyen iş emirlerinin hedef bitişi kayar.
ALTER TABLE fiyat_teklifi ADD COLUMN ek_sure_gun integer CHECK (ek_sure_gun BETWEEN 1 AND 365);
