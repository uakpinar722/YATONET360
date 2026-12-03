-- 0559 tablolarının uygulama hesabı yetkileri (YG-566, YG-489). Silme yetkisi verilmez; imha alan temizleyerek yapılır.
GRANT SELECT, INSERT, UPDATE ON gelen_ileti, akilli_baglanti TO yatonet_uygulama;
GRANT UPDATE (cihaz_turu, cihaz_turu_zamani) ON kullanici_hesabi TO yatonet_uygulama;
