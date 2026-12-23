-- 0660 geri dönüş: VKL-K1 Kalite süreci işareti kaldırılır (işaretli kayıtlar yeniden Risk Uzmanı vekiline açılır).
ALTER TABLE ic_denetim DROP COLUMN IF EXISTS kalite_sureci;
-- DNT-17 geri dönüş: İkinci Onay aşamasındaki talep uygulamaya (Teknik Atama) döner; ikinci onay sütunları kaldırılır.
UPDATE erisim_talebi SET talep_asamasi = 'Teknik Atama' WHERE talep_asamasi = 'İkinci Onay';
ALTER TABLE erisim_talebi DROP CONSTRAINT erisim_talebi_talep_asamasi_check;
ALTER TABLE erisim_talebi ADD CONSTRAINT erisim_talebi_talep_asamasi_check CHECK (talep_asamasi IN ('Başvuru', 'İş Onayı', 'Teknik Atama', 'Bildirim', 'Reddedildi', 'İade Edildi'));
ALTER TABLE erisim_talebi DROP COLUMN IF EXISTS ikinci_onay_isteyen, DROP COLUMN IF EXISTS ikinci_onay_veren, DROP COLUMN IF EXISTS ikinci_onay_zamani;
