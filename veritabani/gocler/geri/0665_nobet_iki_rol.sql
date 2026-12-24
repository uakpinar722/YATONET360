-- 0665 geri dönüş: pasif vardiyalar yeniden etkin olur; aktif sütunu ve katman kısıtı kaldırılır. Aktarılan nöbet çağrıları GMY kademesinde kalır.
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT IF EXISTS nobet_vardiyasi_aktif_katman_check;
ALTER TABLE nobet_vardiyasi DROP COLUMN IF EXISTS aktif;
