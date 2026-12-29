-- BLG-3 (CEO 29.12.2026): onarım iş emri olmadan (yalnız keşif iş emriyle) Kontrol veya Teslim aşamasına geçmiş Aktif dosyalar Uygulama aşamasına geri alınır.
-- BLG-2 ile Kontrol kapısı artık keşif iş emrini saymaz; bu göç eski kapıyla geçmiş kayıtları aynı kurala getirir. Genel kuraldır (dosya numarası yazılmaz),
-- tekrar çalıştırılabilir (ikinci çalıştırmada aday kalmaz). Kayıt silinmez: dosyanın aşaması güncellenir, durum geçmişine (dosya_statu_gecmisi, statuYaz ile aynı tablo)
-- ve denetim izine birer satır yazılır; bu dosyaların Kontrol veya Teslim aşamasına ait bekleyen "Aşama Kapısı Eksiği" kartları Yerine Geçti olur. Yeni tablo ve durum değeri yoktur.
-- Kural tek yerde: onarim_is_emri_var(dosya) en az bir keşif dışı iş emri (Taslak, İptal, Yerine Geçti dışında) olup olmadığını söyler (Kontrol kapısıyla aynı kural).
CREATE OR REPLACE FUNCTION onarim_is_emri_var(d uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$
  SELECT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d AND e.is_emri_turu <> 'KN' AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti'))
$f$;
GRANT EXECUTE ON FUNCTION onarim_is_emri_var(uuid) TO yatonet_uygulama;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT d.kimlik, d.statu, d.asama, d.dosya_no FROM dosya d
            WHERE d.statu = 'Aktif' AND d.asama IN ('Kontrol', 'Teslim')
              AND NOT onarim_is_emri_var(d.kimlik) LOOP
    UPDATE dosya SET asama = 'Uygulama', guncelleme_zamani = now() WHERE kimlik = r.kimlik;
    INSERT INTO dosya_statu_gecmisi (dosya_ref, onceki_statu, onceki_asama, yeni_statu, yeni_asama, gerekce, sonraki_sorumlu_rol, olusturan_ref)
    VALUES (r.kimlik, r.statu, r.asama, r.statu, 'Uygulama', 'BLG-3: onarım iş emri olmadan Kontrol aşamasına geçilmişti; Uygulama aşamasına geri alındı.', 'Dosya Sorumlusu', NULL);
    INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
    VALUES (NULL, 'Dosya Aşaması', 'Dosya', r.kimlik::text, jsonb_build_object('asama', r.asama), jsonb_build_object('asama', 'Uygulama'), 'Sistem', 'Başarılı',
            'BLG-3: onarım iş emri olmadan Kontrol aşamasına geçilmişti; Uygulama aşamasına geri alındı.', '');
    UPDATE is_karti SET durum = 'Yerine Geçti' WHERE tur = 'Aşama Kapısı Eksiği' AND nesne_kimligi = r.kimlik::text AND durum IN ('Bekliyor', 'İade Edildi')
      AND (baslik LIKE '%Teslim Aşamasına Geçiş İçin Eksik' OR baslik LIKE '%Kontrol Aşamasına Geçiş İçin Eksik');
  END LOOP;
END $$;
