-- OND-06 (29.12.2026): dış kullanıcı cep telefonunu profilinden değiştirir; yeni numaraya SMS kodu gider, kod doğrulanınca hesap (ve kullanıcı adı telefonsa o da)
-- güncellenir. Bekleyen talep bu tabloda 15 dakika tutulur (e-posta değişikliğindeki eposta_degisikligi ile aynı düzen). Yeni durum değeri eklenmez.
CREATE TABLE IF NOT EXISTS telefon_degisikligi (kullanici_ref text PRIMARY KEY REFERENCES kullanici_hesabi (kimlik), yeni_telefon text NOT NULL, kod_ozeti text NOT NULL, son_gecerlilik timestamptz NOT NULL, deneme integer NOT NULL DEFAULT 0);
COMMENT ON TABLE telefon_degisikligi IS 'OND-06: profilden cep telefonu değişikliği; SMS kodu doğrulanınca kayıt silinir';
GRANT SELECT, INSERT, UPDATE, DELETE ON telefon_degisikligi TO yatonet_uygulama;
