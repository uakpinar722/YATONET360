-- KVK-T1 (CEO 22.12.2026): KVKK-03 Çözüm Ortağı aydınlatma metninde rol adı R01'e göre "Hukuk, Risk ve Uyum Direktörünün onayıyla" olur; metnin
-- başka bir yeri değişmez. Yeni sürüm R01 yürürlüğe girer, R00 "Yerine Geçti" olarak saklanır (silinmez); CEO onayı değişiklik gerekçesine ve
-- onaylayan alanına (etkin CEO hesabı) yazılır. Yeni sürüm, KVKK-03 kullanıcılarında (İş Birliği Firması) aydınlatma adımını sonraki girişte yeniden açar
-- (KVKK-10 Bölüm 5, adimlar.ts eksikAdimlar). Temiz kurulumda metin tablosu boştur; R01 kurulumda veri/metinler/KVKK-03_tr.json dosyasından yüklenir.
INSERT INTO hukuki_metin (kod, dil, surum, baslik, govde, durum, degisiklik_gerekcesi)
SELECT kod, dil, 'R01', baslik, replace(govde::text, 'Hukuk ve Uyum Direktörünün onayıyla', 'Hukuk, Risk ve Uyum Direktörünün onayıyla')::jsonb, 'Yürürlükte', NULL
  FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R00'
ON CONFLICT (kod, dil, surum) DO NOTHING;
UPDATE hukuki_metin SET durum = 'Yürürlükte', yukleme_zamani = now(),
       degisiklik_gerekcesi = 'KVK-T1: rol adı R01 örgüt yapısına göre Hukuk, Risk ve Uyum Direktörü olarak güncellendi; metnin başka bir yeri değişmedi. CEO onayı: 22.12.2026.',
       onaylayan_ref = coalesce(onaylayan_ref, (SELECT a.kullanici_ref FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref JOIN kullanici_hesabi h ON h.kimlik = a.kullanici_ref
                                                 WHERE r.rol_adi = 'CEO' AND a.atama_durumu = 'Aktif' AND a.atama_turu IN ('Olağan', 'Asıl') AND h.hesap_durumu = 'Aktif' ORDER BY a.olusturma_zamani LIMIT 1))
 WHERE kod = 'KVKK-03' AND surum = 'R01' AND durum IN ('Yürürlükte', 'Taslak');
UPDATE hukuki_metin SET durum = 'Yerine Geçti' WHERE kod = 'KVKK-03' AND surum = 'R00' AND durum = 'Yürürlükte'
   AND EXISTS (SELECT 1 FROM hukuki_metin WHERE kod = 'KVKK-03' AND surum = 'R01' AND durum = 'Yürürlükte');
