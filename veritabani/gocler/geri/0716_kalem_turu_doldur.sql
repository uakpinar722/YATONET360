-- 0716 geri dönüş: göçün doldurduğu Kalem Türü değerleri yeniden boş olur; kayıt tablosu korunur (silme yapılmaz).
UPDATE kapsam_satiri s SET kalem_turu = NULL FROM goc_0716_kalem_turu g WHERE g.tablo = 'kapsam_satiri' AND g.kimlik = s.kimlik;
UPDATE fiyat_teklifi_kalemi k SET kalem_turu = NULL FROM goc_0716_kalem_turu g WHERE g.tablo = 'fiyat_teklifi_kalemi' AND g.kimlik = k.kimlik;
COMMENT ON COLUMN kapsam_satiri.kalem_turu IS 'KTR-1 (0711): teklif kalem türü (karar 54); boşsa nitelik ve bedel türünden türetilir';
