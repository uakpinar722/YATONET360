SELECT count(DISTINCT is_anlami) = 1 AS tamam, 'Onaylandı tek anlamlı' AS ad FROM durum_sozlugu WHERE durum = 'Onaylandı';
SELECT count(DISTINCT is_anlami) = 1 AS tamam, 'Reddedildi tek anlamlı' AS ad FROM durum_sozlugu WHERE durum = 'Reddedildi';
