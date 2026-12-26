-- 0677 geri dönüş: dosya ekibi önerisi tablosu ve durum sözlüğü satırları kaldırılır; öneriyle yazılmış dosya ekibi atamaları (dosya_ekibi_atamasi) yerinde kalır.
DROP TABLE IF EXISTS dosya_ekip_onerisi;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'dosya_ekip_onerisi';
