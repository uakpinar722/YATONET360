-- 0596 geri dönüş
DELETE FROM durum_sozlugu WHERE kayit_turu = 'belge_imza_talebi';
DROP TABLE belge_imza_dogrulama;
DROP TABLE belge_imza_talebi;
DROP TABLE guvenlik_sunucu_envanteri;
ALTER TABLE geri_yukleme_testi DROP CONSTRAINT geri_yukleme_testi_kaydeden, DROP COLUMN ajan_ref, ALTER COLUMN kaydeden_ref SET NOT NULL;
ALTER TABLE yedek_islem_talebi DROP COLUMN uygulama_sonucu, DROP COLUMN uygulama_zamani, DROP COLUMN uygulama_notu;
ALTER TABLE kir_cam_erisim DROP COLUMN sunucu_sonucu, DROP COLUMN sunucu_zamani, DROP COLUMN sunucu_notu;
