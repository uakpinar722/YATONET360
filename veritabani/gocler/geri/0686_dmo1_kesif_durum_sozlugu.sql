-- 0686 geri dönüş: keşif "Yerine Geçti" durumu ve Planlandı durumundan izinli geçişi sözlükten çıkar (0685 geri alınmadan önce uygulanır).
UPDATE durum_sozlugu SET izinli_gecisler = array_remove(izinli_gecisler, 'Yerine Geçti') WHERE kayit_turu = 'kesif' AND durum = 'Planlandı';
DELETE FROM durum_sozlugu WHERE kayit_turu = 'kesif' AND durum = 'Yerine Geçti';
