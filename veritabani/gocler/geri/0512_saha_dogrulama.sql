-- 0512 geri dönüş: saha doğrulama bölümü kaldırılır.
DROP TRIGGER IF EXISTS durum_gecis_saha_dogrulama_durumu ON brans_yetkinligi; -- kurulumun bağladığı durum geçiş denetimi
DELETE FROM durum_sozlugu WHERE kayit_turu = 'brans_yetkinligi' AND durum IN ('Bekliyor', 'Uygun Bulundu', 'Uygun Değil');
ALTER TABLE brans_yetkinligi DROP COLUMN saha_dogrulama_durumu, DROP COLUMN saha_dogrulama_yontemi, DROP COLUMN saha_dogrulama_notu,
  DROP COLUMN saha_dogrulama_isteyen_ref, DROP COLUMN saha_dogrulayan_ref, DROP COLUMN saha_dogrulama_zamani;
