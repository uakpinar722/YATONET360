-- 0516 geri dönüş: parçalı yükleme tablosu kaldırılır (yarım kalan aktarımlar düşer; yüklenmiş belgeler etkilenmez).
DELETE FROM degisiklik_izi_disi WHERE tablo = 'parcali_yukleme';
DROP TABLE parcali_yukleme;
