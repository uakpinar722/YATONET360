-- 0701 geri dönüş: durdurma öncesi statü sütunu kaldırılır; yeniden başlatılan iş eskisi gibi doğrudan Aktif olur.
ALTER TABLE is_emri DROP COLUMN IF EXISTS durdurma_onceki_statu;
