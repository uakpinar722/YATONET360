-- 0541 geri dönüş: bağlar ve tetikleyiciler kaldırılır; göçle açılan ana kayıtlar veri olarak kalır.
DROP TRIGGER musteri_faturasi_muhatap_taraf ON musteri_faturasi;
DROP TRIGGER fiyat_teklifi_muhatap_taraf ON fiyat_teklifi;
DROP FUNCTION fatura_muhatap_taraf();
DROP FUNCTION teklif_muhatap_taraf();
ALTER TABLE musteri_faturasi DROP COLUMN muhatap_taraf_ref;
ALTER TABLE fiyat_teklifi DROP COLUMN muhatap_taraf_ref;
DROP FUNCTION muhatap_taraf(uuid, text);
ALTER TABLE dosya_tarafi ALTER COLUMN taraf_ref DROP NOT NULL;
DROP TRIGGER dosya_tarafi_ana_kayit ON dosya_tarafi;
DROP FUNCTION dosya_tarafi_ana_kayit();
DROP FUNCTION taraf_ana_kayit(text, text, text, text, text, text, text);
