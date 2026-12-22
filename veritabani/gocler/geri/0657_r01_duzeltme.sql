-- 0657 geri dönüş (kısmi): metin kütüphanesi sahibinin sütun varsayılanı ve göç işareti eski hâline döner.
-- Veri düzeltmeleri (kart türü, izin, Durum Sözlüğü ve tanım metinleri, sahip rolleri, makam yükseltmeleri) geri alınmaz: bunlar 0646'nın hatalarıdır ve
-- R01 kodu düzeltilmiş veriyle çalışır; geri alınırsa açık kartlar yeniden kilitlenir. Yükseltilen makamlar denetim izinde ("Görev Ayrılığı Makamı Yükseltildi", "R01 Makam Düzeltmesi") eski değeriyle durur.
ALTER TABLE sablon_metni ALTER COLUMN sahip_rol SET DEFAULT 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü';
COMMENT ON COLUMN sablon_metni.sahip_rol IS NULL;
