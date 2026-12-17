-- ROL-4 (CEO 17.12.2026): muhasebe kadrosunun tek sahibi Genel Müdür Yardımcısı olduğundan, görev ayrılığı gereği ödeme talimatını hazırlayan kişi
-- ödemeyi kaydedemiyor ve dosya kapanamıyordu. Muhasebe ve Finans Yöneticisi ikinci sahip olarak Hukuk ve Uyum Direktörüne ikiz görevle verilir.
INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, aciklama, sira)
VALUES ('Hukuk ve Uyum Direktörü', 'Muhasebe ve Finans Yöneticisi', 'İkiz Görev', '{}', 'İkinci sahip; ödeme kaydı (görev ayrılığı)', 110)
ON CONFLICT (asil_rol_adi, rol_adi) DO NOTHING;
