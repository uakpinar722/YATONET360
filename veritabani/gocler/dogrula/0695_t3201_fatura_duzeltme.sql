-- T3-201 (0695) doğrulaması: kur gerekçesi ve düzeltme sayısı sütunları ile elle kur farkı parametresi yerindedir.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'musteri_faturasi' AND column_name = 'kur_gerekcesi') AS tamam, 'T3-201: elle kur gerekçesi sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'musteri_faturasi' AND column_name = 'duzeltme_sayisi') AS tamam, 'T3-201: fatura düzeltme sayısı sütunu' AS ad;
SELECT EXISTS (SELECT 1 FROM sistem_parametresi WHERE kod = 'elle_kur_sapma_yuzde') AS tamam, 'T3-201: elle kur farkı parametresi' AS ad;
