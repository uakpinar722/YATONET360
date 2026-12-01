SELECT count(*) = 0 AS tamam, 'ana kayda bağlı olmayan dosya tarafı' AS ad FROM dosya_tarafi WHERE taraf_ref IS NULL;
SELECT count(*) = 3 AS tamam, 'ana kayıt tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('dosya_tarafi_ana_kayit', 'fiyat_teklifi_muhatap_taraf', 'musteri_faturasi_muhatap_taraf');
