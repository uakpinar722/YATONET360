-- 0674 geri dönüş: onaylayan taraf sütunu kaldırılır; onay kayıtlarının kişi, zaman ve kanal bilgisi yerinde kalır.
ALTER TABLE sigorta_onayi DROP COLUMN IF EXISTS onaylayan_taraf;
