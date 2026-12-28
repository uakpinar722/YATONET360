-- DMO-1 (28.12.2026): 0685 keşif durumlarına "Yerine Geçti" ekledi; birleşik durum sözlüğüne (YG-1365) aynı ortak anlamla kaydedilir (iş kartı ve belge sürümüyle aynı anlam).
-- Keşif iş emri yokken açılmış bekleyen plan kurulum eşitlemesinde sistemce kapatılır; Planlandı durumundan izinli geçiştir.
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
VALUES ('kesif', 'Yerine Geçti', 'Kaydın yeni sürümü yürürlüğe girdi; bu sürüm yalnız geçmiş için saklanır.', 'Yurt içi dosyada keşif iş emri yokken açılmış bekleyen keşif planını sistem kurulum eşitlemesinde kapatınca (DMO-1; keşfi çözüm ortağı keşif iş emriyle yapar)', 'Son durum; değişmez', 'Sistem', '{}'::text[], false, false, NULL, NULL)
ON CONFLICT (kayit_turu, durum) DO NOTHING;
UPDATE durum_sozlugu SET izinli_gecisler = array_append(izinli_gecisler, 'Yerine Geçti') WHERE kayit_turu = 'kesif' AND durum = 'Planlandı' AND NOT 'Yerine Geçti' = ANY (izinli_gecisler);
