-- 0514 geri dönüş: görüntüleme izi tablosu kaldırılır (izdeki satırlar da silinir).
DELETE FROM degisiklik_izi_disi WHERE tablo = 'goruntuleme_izi';
DROP TABLE goruntuleme_izi;
