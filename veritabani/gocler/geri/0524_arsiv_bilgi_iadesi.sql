-- 0524 geri dönüş: arşiv devrinde bilgi iadesi ve imha alanları kaldırılır.
ALTER TABLE dosya_arsiv_devri DROP COLUMN bilgi_iadesi, DROP COLUMN bilgi_iadesi_aciklama;
