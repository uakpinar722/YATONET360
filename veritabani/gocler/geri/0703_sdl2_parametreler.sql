-- 0703 geri dönüş: SDL-2 parametreleri, geri çekme sütunları ve "Geri Çekildi" durumu kaldırılır (geri çekilmiş kayıt varsa Gönderildi olarak kalır).
DELETE FROM sistem_parametresi WHERE kod IN ('dis_gonderim_geri_cekme_dk', 'teknik_kabul_ikinci_imza_esik_eur', 'teklif_parasal_onay_esik_eur', 'odeme_talimati_tid_esik_eur');
UPDATE durum_sozlugu SET izinli_gecisler = array_remove(izinli_gecisler, 'Geri Çekildi') WHERE kayit_turu = 'sigorta_gonderim' AND durum = 'Gönderildi';
DELETE FROM durum_sozlugu WHERE kayit_turu = 'sigorta_gonderim' AND durum = 'Geri Çekildi';
UPDATE sigorta_gonderim SET durum = 'Gönderildi' WHERE durum = 'Geri Çekildi';
ALTER TABLE sigorta_gonderim DROP CONSTRAINT IF EXISTS sigorta_gonderim_durum_check;
ALTER TABLE sigorta_gonderim ADD CONSTRAINT sigorta_gonderim_durum_check CHECK (durum IN ('Teyit Bekliyor', 'Birinci Teyit', 'Gönderildi', 'İptal'));
ALTER TABLE sigorta_gonderim DROP COLUMN IF EXISTS geri_cekme_zamani;
ALTER TABLE sigorta_gonderim DROP COLUMN IF EXISTS otomatik;
