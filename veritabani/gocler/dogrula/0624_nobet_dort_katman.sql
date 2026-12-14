SELECT NOT EXISTS (SELECT 1 FROM nobet_vardiyasi WHERE katman = 'Yönetici') AS tamam, 'NBT-1: dört nöbet katmanı' AS ad;
