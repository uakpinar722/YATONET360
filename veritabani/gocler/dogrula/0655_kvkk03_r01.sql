SELECT NOT EXISTS (SELECT 1 FROM hukuki_metin WHERE kod = 'KVKK-03' AND durum = 'Yürürlükte' AND govde::text LIKE '%Hukuk ve Uyum Direktörünün%')
   AND (NOT EXISTS (SELECT 1 FROM hukuki_metin WHERE kod = 'KVKK-03')
        OR EXISTS (SELECT 1 FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R01' AND durum = 'Yürürlükte' AND govde::text LIKE '%Hukuk, Risk ve Uyum Direktörünün onayıyla%')) AS tamam,
  'KVK-T1: KVKK-03 R01 yürürlükte, eski rol adlı sürüm yürürlükte değil' AS ad;
