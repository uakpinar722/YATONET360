-- RK2-A (CEO 26.12.2026): "Ruhsat ve Kimlik Belgelerini Yükle" ayrı iş kartı olmaktan çıkar; eksik ruhsat ve kimlik belgesi dosya sayfasında tek satır yönlendirmeyle görünür.
-- Bekleyen eski kartlar silinmez, kurulumda "Yerine Geçti" durumuyla kapatılır (portal.ts ruhsatKimlikGorevleriniEsitle). İş kartı durumlarına "Yerine Geçti" eklenir:
-- iş, yerini alan başka bir düzenle (kart yerine ekran yönlendirmesi) sürdüğü için kart sonuçlanmadan kapanır. Ortak ad tek anlamlıdır (belge sürümü ve iş emriyle aynı anlam).
ALTER TABLE is_karti DROP CONSTRAINT IF EXISTS is_karti_durum_check;
ALTER TABLE is_karti ADD CONSTRAINT is_karti_durum_check CHECK (durum IN ('Bekliyor', 'İade Edildi', 'Onaylandı', 'Reddedildi', 'Tamamlandı', 'Geri Çekildi', 'Yerine Geçti'));
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
VALUES ('is_karti', 'Yerine Geçti', 'Kaydın yeni sürümü yürürlüğe girdi; bu sürüm yalnız geçmiş için saklanır.', 'Kartın işi yeni düzenle (ör. RK2-A: ruhsat ve kimlik eksiği dosya sayfasında tek satır yönlendirme) sürdüğünde sistem bekleyen kartı kapatınca', 'Son durum; değişmez', 'Sistem', '{}'::text[], false, false, NULL, NULL)
ON CONFLICT (kayit_turu, durum) DO NOTHING;
UPDATE durum_sozlugu SET izinli_gecisler = array_append(izinli_gecisler, 'Yerine Geçti') WHERE kayit_turu = 'is_karti' AND durum = 'Bekliyor' AND NOT 'Yerine Geçti' = ANY (izinli_gecisler);
