-- 0654 geri dönüş: R01 taslağa döner (kayıt silinmez), R00 varsa yeniden yürürlüğe girer.
UPDATE hukuki_metin SET durum = 'Taslak' WHERE kod = 'KVKK-03' AND surum = 'R01';
UPDATE hukuki_metin SET durum = 'Yürürlükte' WHERE kod = 'KVKK-03' AND surum = 'R00' AND durum = 'Yerine Geçti';
