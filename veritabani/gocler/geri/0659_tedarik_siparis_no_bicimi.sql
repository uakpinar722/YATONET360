-- 0659 geri dönüş (kısmi): göç işareti kaldırılır. Yeni numaralar geri alınmaz: kod eski biçimi üretmez ve yeni numara sayaçtan alınmıştır;
-- geri alınırsa iki biçim yeniden karışır. Eski numaralar kayıt izinde (kayit_degisikligi, tablo tedarik_siparisi, aktor 'göç 0659') durur.
COMMENT ON COLUMN tedarik_siparisi.siparis_no IS NULL;
