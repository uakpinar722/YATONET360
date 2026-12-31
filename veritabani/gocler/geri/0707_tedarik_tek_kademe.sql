-- 0707 geri dönüş: tedarik siparişi tek kademe eşiği kaldırılır (program varsayılanla çalışmayı sürdürür).
DELETE FROM sistem_parametresi WHERE kod = 'tedarik_siparisi_tek_kademe_esik_eur';
