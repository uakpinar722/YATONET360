-- 0551 geri dönüş
DROP TRIGGER kurulus_olay_zamani ON kurulus;
DROP TRIGGER hakedis_olay_zamani ON hakedis;
DROP TRIGGER tedarik_siparisi_olay_zamani ON tedarik_siparisi;
DROP FUNCTION olay_zamani_damgala();
ALTER TABLE kurulus DROP COLUMN aktivasyon_zamani, DROP COLUMN ilk_kisitlama_zamani;
ALTER TABLE hakedis DROP COLUMN dogrulama_zamani;
ALTER TABLE tedarik_siparisi DROP COLUMN tedarikci_yanit_zamani;
