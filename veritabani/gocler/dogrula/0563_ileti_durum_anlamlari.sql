SELECT count(DISTINCT is_anlami) = 1 AS tamam, 'Dosyaya Aktarıldı tek anlam' AS ad FROM durum_sozlugu WHERE durum = 'Dosyaya Aktarıldı';
SELECT count(DISTINCT is_anlami) = 1 AS tamam, 'Kapatıldı tek anlam' AS ad FROM durum_sozlugu WHERE durum = 'Kapatıldı';
SELECT count(DISTINCT is_anlami) = 1 AS tamam, 'Gelen Talep tek anlam' AS ad FROM durum_sozlugu WHERE durum = 'Gelen Talep';
