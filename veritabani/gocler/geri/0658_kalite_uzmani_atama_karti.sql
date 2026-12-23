-- 0658 geri dönüş (kısmi): göç işareti kaldırılır. Açık kartların sahibi geri alınmaz: Kalite Uzmanında dosyaya atama izni (dosya.ata.kalite) yoktur,
-- geri alınırsa kart işlenemez hâle gelir. Eski sahip kayıt izinde (kayit_degisikligi, is_karti) durur.
COMMENT ON COLUMN is_karti.sahip_rol_ref IS NULL;
