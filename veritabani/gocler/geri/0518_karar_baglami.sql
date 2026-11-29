-- 0518 geri dönüş: karar adımındaki belge sürümü, içerik özeti ve oturum bağı kaldırılır.
ALTER TABLE is_karti_adim DROP COLUMN belge_surumu, DROP COLUMN belge_ozeti, DROP COLUMN oturum_ref;
