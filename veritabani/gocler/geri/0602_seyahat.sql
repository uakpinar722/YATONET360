-- 0602 geri dönüş: seyahat tabloları ve durum sözlüğü satırları kaldırılır.
DELETE FROM durum_sozlugu WHERE kayit_turu IN ('seyahat_talebi', 'seyahat_rezervasyonu');
DROP TABLE seyahat_masrafi;
DROP TABLE seyahat_rezervasyonu;
DROP TABLE seyahat_talebi;
