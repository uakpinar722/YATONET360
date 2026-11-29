-- 0515 geri dönüş: bildirim sınıflandırması ve görüntüleme izindeki hizmet/amaç sütunları kaldırılır.
DROP TRIGGER bildirim_sinifla ON bildirim;
DROP FUNCTION bildirim_sinifla();
ALTER TABLE bildirim DROP COLUMN amac, DROP COLUMN bilgi_sinifi;
ALTER TABLE goruntuleme_izi DROP COLUMN hizmet, DROP COLUMN amac;
