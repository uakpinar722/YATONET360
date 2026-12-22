SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE tablename = 'gonderim' AND indexname = 'gonderim_kullanici')
   AND EXISTS (SELECT 1 FROM pg_indexes WHERE tablename = 'gonderim' AND indexname = 'gonderim_kuyruk_oncelik') AS tamam,
  'DNT-192, DNT-184: gönderim kişi ve öncelikli kuyruk dizinleri' AS ad;
