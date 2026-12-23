-- DNT-19a (R01 §9, CEO 19.12.2026): "Bilgi İşlem Uzmanının yaptığı yetki değişikliklerinde ikinci onay Ticari İşler Direktöründedir; aynı kişi olduğunda onay
-- Genel Müdür Yardımcısına çıkar." Kendi rolüyle Bilgi İşlem Uzmanının uyguladığı erişim talebi de ikinci onaydan sonra uygulanır (erisim.ts, makam.ts
-- yetkiIkinciOnayMakami). Yapı değişmez (0660 sütunları ve İkinci Onay aşaması kullanılır); yalnız ikinci onayı verenin sütun açıklaması güncellenir.
COMMENT ON COLUMN erisim_talebi.ikinci_onay_veren IS 'DNT-17, DNT-19a (0661): yetki değişikliğine ikinci onayı veren (Ticari İşler Direktörü; Bilgi İşlem Uzmanı adımını Ticari İşler Direktörü yürütürken Genel Müdür Yardımcısı; görev ayrılığında bir üst makam).';
