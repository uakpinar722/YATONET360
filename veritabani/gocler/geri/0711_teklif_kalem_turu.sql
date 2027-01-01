-- 0711 geri dönüş: kalem türü sütunları kaldırılır; nitelik ve bedel türü değişmeden kalır.
ALTER TABLE fiyat_teklifi_kalemi DROP COLUMN IF EXISTS kalem_turu;
ALTER TABLE kapsam_satiri DROP COLUMN IF EXISTS kalem_turu;
