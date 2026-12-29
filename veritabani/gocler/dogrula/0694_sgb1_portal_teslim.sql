-- SGB-1 (0694) doğrulaması: gönderimlerde ulaşma kanalı sütunu vardır ve gönderilmiş her kayıtta doludur.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'sigorta_gonderim' AND column_name = 'teslim_kanali') AS tamam, 'SGB-1: gönderim ulaşma kanalı sütunu' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM sigorta_gonderim WHERE durum = 'Gönderildi' AND teslim_kanali IS NULL) AS tamam, 'SGB-1: gönderilmiş kayıtların ulaşma kanalı dolu' AS ad;
