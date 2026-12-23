-- VKL-K1 (CEO 23.12.2026, A; K9C-K4R istisnası): iç denetim kaydına "Kalite süreci" işareti. Risk Uzmanına vekâlet eden Kalite Uzmanı işaretli kayıtta işlem yapamaz;
-- kaydı CEO'nun görevlendirdiği kişi yürütür (etik_denetim.ts, ic_denetci.ts, ic_denetim_ek.ts). Mevcut kayıtlar false (işaretsiz) başlar.
-- Saklama kapsamı (saklama_kapsami.ts, ic_denetim tablosu) ve değişiklik izi (kayit_iz tetikleyicisi, 0513) tablo düzeyindedir; yeni sütunu kendiliğinden kapsar.
ALTER TABLE ic_denetim ADD COLUMN kalite_sureci boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN ic_denetim.kalite_sureci IS 'VKL-K1 (0660): denetlenen süreç kalite sürecidir; Risk Uzmanına vekâlet eden Kalite Uzmanı işlem yapamaz, CEO görevlendirir.';

-- DNT-17 (R01 §8–§9, CEO 19.12.2026): Bilgi İşlem Uzmanı adımını Ticari İşler Direktörü yürütürken (vekâlet ya da ikiz görev) yetki değişikliği (erişim talebi
-- uygulaması) Genel Müdür Yardımcısının ikinci onayından sonra yapılır. Yeni aşama İkinci Onay; isteyen, veren ve zamanı kayda yazılır (erisim.ts).
ALTER TABLE erisim_talebi ADD COLUMN ikinci_onay_isteyen text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN ikinci_onay_veren text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN ikinci_onay_zamani timestamptz;
ALTER TABLE erisim_talebi DROP CONSTRAINT erisim_talebi_talep_asamasi_check;
ALTER TABLE erisim_talebi ADD CONSTRAINT erisim_talebi_talep_asamasi_check CHECK (talep_asamasi IN ('Başvuru', 'İş Onayı', 'Teknik Atama', 'İkinci Onay', 'Bildirim', 'Reddedildi', 'İade Edildi'));
COMMENT ON COLUMN erisim_talebi.ikinci_onay_veren IS 'DNT-17 (0660): Bilgi İşlem Uzmanı adımını Ticari İşler Direktörü yürütürken yetki değişikliğine ikinci onayı veren (Genel Müdür Yardımcısı; görev ayrılığında CEO).';
