-- ESK-1 (0696) doğrulaması: kartta hatırlatma zamanı ve hatırlatan rol sütunları yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_karti' AND column_name = 'hatirlatma_zamani') AS tamam, 'ESK-1: kart hatırlatma zamanı sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'is_karti' AND column_name = 'hatirlatan_rol') AS tamam, 'ESK-1: hatırlatan rol sütunu' AS ad;
