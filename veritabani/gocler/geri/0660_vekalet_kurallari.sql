-- 0660 geri dönüş: VKL-K1 Kalite süreci işareti kaldırılır (işaretli kayıtlar yeniden Risk Uzmanı vekiline açılır).
ALTER TABLE ic_denetim DROP COLUMN IF EXISTS kalite_sureci;
