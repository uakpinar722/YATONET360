-- ROL-1 düzeltmesi (CEO 10.12.2026): beşinci kişi Teknik Müdür değil Teknik ve Operasyon Direktörüdür. Teknik Müdür rolü ona geçici vekil olarak geçer,
-- önceki Teknik Müdür ikiz görevleri ona aktarılır; GMY'deki Teknik ve Operasyon Direktörü vekilliği kalkar. Operasyon Müdürlüğü GMY'de kalır (ROL-3).
UPDATE ikiz_gorev_plani SET asil_rol_adi = 'Teknik ve Operasyon Direktörü', sira = sira + 10 WHERE asil_rol_adi = 'Teknik Müdür';
DELETE FROM ikiz_gorev_plani WHERE asil_rol_adi = 'Genel Müdür Yardımcısı' AND rol_adi = 'Teknik ve Operasyon Direktörü';
INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, aciklama, sira)
VALUES ('Teknik ve Operasyon Direktörü', 'Teknik Müdür', 'Geçici Vekil', '{}', NULL, 10);
UPDATE ikiz_gorev_plani SET aciklama = 'İkinci sahip; yalnız atama ve onay (Teknik ve Operasyon Direktörünün kendi dosya ataması ve hazırladığının onayı)'
 WHERE asil_rol_adi = 'Genel Müdür Yardımcısı' AND rol_adi = 'Teknik Müdür';
