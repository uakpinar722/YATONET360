-- 0557 geri dönüş
DELETE FROM degisiklik_izi_disi WHERE tablo IN ('ortam_etiketi', 'dagitim_kaydi');
DROP TRIGGER yz_oneri_duzeltme_iz ON yz_oneri_duzeltme;
DROP TRIGGER harita_katmani_iz ON harita_katmani;
