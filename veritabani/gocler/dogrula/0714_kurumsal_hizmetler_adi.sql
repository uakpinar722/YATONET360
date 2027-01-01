-- SDE-4 (0714) doğrulaması: etkin derslerde eski ekran adları kalmamıştır.
SELECT NOT EXISTS (SELECT 1 FROM akademi_ders WHERE aktif AND (icerik LIKE '%İdari Talebim%' OR icerik LIKE '%Diğer Sayfalarım%')) AS tamam, 'SDE-4: Kurumsal Hizmetler adı derslerde' AS ad;
