-- 0694 geri dönüş: ulaşma kanalı sütunu kaldırılır.
ALTER TABLE sigorta_gonderim DROP COLUMN IF EXISTS teslim_kanali;
