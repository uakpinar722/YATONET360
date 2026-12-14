-- 0625 geri dönüş: belirlenmemiş dosya kalmamalıdır.
ALTER TABLE dosya DROP CONSTRAINT dosya_musteri_turu_aciklama_check;
ALTER TABLE dosya DROP COLUMN musteri_turu_aciklama;
ALTER TABLE dosya DROP CONSTRAINT dosya_musteri_turu_check;
ALTER TABLE dosya ADD CONSTRAINT dosya_musteri_turu_check CHECK (musteri_turu IN ('Sigorta Şirketi', 'Kurumsal Müşteri', 'Bireysel Müşteri'));
