-- SDE-4 (CEO 01.01.2027, karar 106 A ve sonraki ad kararları): üst çubuktaki "İdari Talebim" girişi "Kurumsal Hizmetler" oldu; ilk kutu "İdari Hizmet Talepleri",
-- "Diğer Sayfalarım" kutusu "Kurumsal Hizmetler", "Taleplerim" tablosu "Talepler". Etkin akademi derslerindeki ekran adları aynı adla güncellenir (yeni sürüm, okuma beyanı yenilenir).
-- Yalnız görünen metin değişir; sayfa kimliği (idari), uç noktalar ve kayıt verisi aynı kalır.
UPDATE akademi_ders SET
  icerik = replace(replace(replace(replace(icerik, 'İdari Talebim · Diğer Sayfalarım', 'Kurumsal Hizmetler'), 'Diğer Sayfalarım', 'Kurumsal Hizmetler'), 'İdari Talebim', 'Kurumsal Hizmetler'), '"Taleplerim" tablosu', '"Talepler" tablosu'),
  surum = surum + 1, degisiklik_notu = 'SDE-4 (CEO 01.01.2027): "İdari Talebim" ve "Diğer Sayfalarım" adları "Kurumsal Hizmetler" oldu; talep listesi "Talepler".'
WHERE aktif AND (icerik LIKE '%İdari Talebim%' OR icerik LIKE '%Diğer Sayfalarım%' OR icerik LIKE '%"Taleplerim" tablosu%');
