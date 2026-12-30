-- SRT-D (0699) doğrulaması: Diğer tür adı sütunu ve kısıtı yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'duyuru_seridi' AND column_name = 'tur_diger') AS tamam, 'SRT-D: duyuru şeridi Diğer tür adı sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'duyuru_seridi_tur_diger_check') AS tamam, 'SRT-D: Diğer tür adı kısıtı' AS ad;
