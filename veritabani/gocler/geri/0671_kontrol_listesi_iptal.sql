-- 0671 geri dönüş: iptal edilen listeler Taslağa döner (Teslim kapısı yeniden bekler), iptal sütunları ve sözlük satırı kaldırılır.
ALTER TABLE kontrol_listesi_kaydi DROP CONSTRAINT IF EXISTS kontrol_listesi_kaydi_iptal_check;
UPDATE kontrol_listesi_kaydi SET statu = 'Taslak' WHERE statu = 'İptal';
ALTER TABLE kontrol_listesi_kaydi DROP CONSTRAINT kontrol_listesi_kaydi_statu_check;
ALTER TABLE kontrol_listesi_kaydi ADD CONSTRAINT kontrol_listesi_kaydi_statu_check CHECK (statu IN ('Taslak', 'Tamamlandı'));
ALTER TABLE kontrol_listesi_kaydi DROP COLUMN IF EXISTS iptal_gerekcesi, DROP COLUMN IF EXISTS iptal_eden_ref, DROP COLUMN IF EXISTS iptal_zamani;
DELETE FROM durum_sozlugu WHERE kayit_turu = 'kontrol_listesi_kaydi' AND durum = 'İptal';
UPDATE durum_sozlugu SET izinli_gecisler = ARRAY['Tamamlandı']::text[], cikis_kosulu = 'Tüm maddeler yanıtlanıp hazırlayan dışında biri onaylayınca Tamamlandı' WHERE kayit_turu = 'kontrol_listesi_kaydi' AND durum = 'Taslak';
