-- 0584 geri dönüş
DELETE FROM eposta_sablon_kurali WHERE gonderen_alan_adi = '*';
ALTER TABLE eposta_sablon_kurali DROP CONSTRAINT eposta_sablon_kurali_tanimlayan;
ALTER TABLE eposta_sablon_kurali ALTER COLUMN tanimlayan_ref SET NOT NULL;
ALTER TABLE eposta_sablon_kurali DROP CONSTRAINT eposta_sablon_kurali_gonderen_alan_adi_check;
ALTER TABLE eposta_sablon_kurali ADD CONSTRAINT eposta_sablon_kurali_gonderen_alan_adi_check CHECK (gonderen_alan_adi ~ '^[a-z0-9.-]+\.[a-z]{2,}$');
