-- 0574 geri dönüş
ALTER TABLE gonderim ADD COLUMN teslim_durumu text CHECK (teslim_durumu IN ('Teslim Edildi', 'Okundu', 'Başarısız'));
GRANT UPDATE (teslim_durumu) ON gonderim TO yatonet_uygulama;
