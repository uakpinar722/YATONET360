SELECT pg_get_constraintdef(oid) LIKE '%Mevzuat Değişikliği Bilgilendirmesi%' AS tamam, 'ŞRT: duyuru şeridi türleri' AS ad FROM pg_constraint WHERE conname = 'duyuru_seridi_tur_check';
