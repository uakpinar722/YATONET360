-- 0613 geri dönüş.
DELETE FROM ikiz_gorev_plani WHERE asil_rol_adi = 'Teknik ve Operasyon Direktörü' AND rol_adi = 'Teknik Müdür';
UPDATE ikiz_gorev_plani SET asil_rol_adi = 'Teknik Müdür', sira = sira - 10 WHERE asil_rol_adi = 'Teknik ve Operasyon Direktörü';
INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, aciklama, sira) VALUES ('Genel Müdür Yardımcısı', 'Teknik ve Operasyon Direktörü', 'Geçici Vekil', '{}', NULL, 20);
UPDATE ikiz_gorev_plani SET aciklama = 'İkinci sahip; Teknik Müdürün kendi dosya atamasını yapmak ve hazırladığını onaylamak için' WHERE asil_rol_adi = 'Genel Müdür Yardımcısı' AND rol_adi = 'Teknik Müdür';
