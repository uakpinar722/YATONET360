-- 0560 geri dönüş
REVOKE UPDATE (cihaz_turu, cihaz_turu_zamani) ON kullanici_hesabi FROM yatonet_uygulama;
REVOKE SELECT, INSERT, UPDATE ON gelen_ileti, akilli_baglanti FROM yatonet_uygulama;
