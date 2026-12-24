-- 0662 geri dönüş (kısmi): göç işareti kaldırılır. Kaldırılan geçici işaretler geri konmaz: kimliği tamamlanmış ve mükerrerlik kontrolü yapılmış yat
-- yeniden geçici olursa teklifi onaya gönderilemez. Eski değer kayıt izinde (kayit_degisikligi, tablo yat) durur.
COMMENT ON COLUMN yat.gecici_kayit IS NULL;
