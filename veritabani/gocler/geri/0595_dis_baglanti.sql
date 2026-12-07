-- 0595 geri dönüş
DROP TABLE varlik_mdm_komutu;
ALTER TABLE varlik DROP COLUMN mdm_kimligi;
ALTER TABLE banka_ekstresi DROP CONSTRAINT banka_ekstresi_yukleyen, DROP COLUMN kaynak, ALTER COLUMN yukleyen_ref SET NOT NULL;
ALTER TABLE tahsilat DROP COLUMN odeme_baglantisi_ref, DROP COLUMN kart_komisyonu_eur;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'odeme_baglantisi';
DROP TABLE odeme_baglantisi;
DROP TABLE muhasebe_gelen_fatura;
DROP TABLE muhasebe_aktarimi;
