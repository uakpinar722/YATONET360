-- 0714 geri dönüş: ders metinleri eski adlara döner (sürüm numarası geri alınmaz; yeni sürüm olarak kaydedilir).
UPDATE akademi_ders SET icerik = replace(replace(icerik, 'Kurumsal Hizmetler', 'İdari Talebim'), '"Talepler" tablosu', '"Taleplerim" tablosu'), surum = surum + 1, degisiklik_notu = '0714 geri dönüş'
WHERE aktif AND degisiklik_notu LIKE 'SDE-4 (CEO 01.01.2027)%';
