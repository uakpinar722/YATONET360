-- 0672 geri dönüş: parametre kaldırılır; program varsayılan 13 haftayla çalışır.
DELETE FROM parametre_onerisi WHERE kod = 'nakit_tahmin_hafta' AND durum = 'Onayda';
DELETE FROM sistem_parametresi WHERE kod = 'nakit_tahmin_hafta';
