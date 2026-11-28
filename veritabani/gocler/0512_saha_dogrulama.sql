-- YG-1430 (FR-SCL-002): Branş Yetkinliği ve Saha Doğrulama tek kayıt; saha doğrulaması branş yetkinliğinin bölümüdür, Teknik Uzman kontrol eder.
ALTER TABLE brans_yetkinligi
  ADD COLUMN saha_dogrulama_durumu text CHECK (saha_dogrulama_durumu IN ('Bekliyor', 'Uygun Bulundu', 'Uygun Değil')),
  ADD COLUMN saha_dogrulama_yontemi text CHECK (saha_dogrulama_yontemi IN ('Saha', 'Uzaktan')),
  ADD COLUMN saha_dogrulama_notu text,
  ADD COLUMN saha_dogrulama_isteyen_ref text REFERENCES kullanici_hesabi (kimlik),
  ADD COLUMN saha_dogrulayan_ref text REFERENCES kullanici_hesabi (kimlik),
  ADD COLUMN saha_dogrulama_zamani timestamptz;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi) VALUES
  ('brans_yetkinligi', 'Bekliyor', 'Kayıt bir işlem veya karar için sırada bekliyor.', 'Sicil Sorumlusu veya Firma Yönetimi Müdürü branş için saha doğrulaması isteyince', 'Teknik Uzman sonucu kaydedince Uygun Bulundu veya Uygun Değil', 'Teknik Uzman', ARRAY['Uygun Bulundu', 'Uygun Değil'], false, false, 'Teknik Uzmana görev', NULL),
  ('brans_yetkinligi', 'Uygun Bulundu', 'Kayıt değerlendirildi ve uygun bulundu.', 'Teknik Uzman saha veya uzaktan doğrulamayı notuyla Uygun kaydedince', 'Yeniden saha doğrulaması istenince Bekliyor', 'Teknik Uzman', ARRAY['Bekliyor'], true, false, 'İsteyene bildirim', NULL),
  ('brans_yetkinligi', 'Uygun Değil', 'Kayıt değerlendirildi ve uygun bulunmadı.', 'Teknik Uzman saha veya uzaktan doğrulamayı notuyla Uygun Değil kaydedince', 'Yeniden saha doğrulaması istenince Bekliyor', 'Teknik Uzman', ARRAY['Bekliyor'], true, false, 'İsteyene bildirim', NULL);
