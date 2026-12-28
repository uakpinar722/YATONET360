-- 0688 geri dönüş: ortak onay ve öneri sütunları kaldırılır (kart önerisi ve kuyruk kayıtları silinmez).
ALTER TABLE kart_onerisi DROP COLUMN IF EXISTS om_onay_ref, DROP COLUMN IF EXISTS om_onay_zamani, DROP COLUMN IF EXISTS tm_onay_ref, DROP COLUMN IF EXISTS tm_onay_zamani, DROP COLUMN IF EXISTS red_gerekcesi, DROP COLUMN IF EXISTS reddeden_rol, DROP COLUMN IF EXISTS maliyet_kaynagi;
ALTER TABLE katalog_gelistirme_kaydi DROP COLUMN IF EXISTS oneriler, DROP COLUMN IF EXISTS maliyet_onerisi_eur, DROP COLUMN IF EXISTS maliyet_kaynagi;
UPDATE durum_sozlugu SET giris_kosulu = 'Teknik ekip dosyada kartela dışı iş için branş, işlem, birim, maliyet ve gerekçeyle öneri girince', cikis_kosulu = 'Ticari İşler Direktörü onaylarsa Eklendi, reddederse Reddedildi',
  yetkili_rol = 'Ticari İşler Direktörü', otomatik_bildirim = 'Kart Önerisi onay kartı Ticari İşler Direktörüne' WHERE kayit_turu = 'kart_onerisi' AND durum = 'Onayda';
