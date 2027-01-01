-- YNT-3 (CEO 01.01.2027, A): Onarım Yöntem Raporu hiçbir branşta kendiliğinden zorunlu değildir; varsayılan "Gerekmez".
-- Teknik Müdür Keşif Paketi onay ekranında (LGM Kontrolü ve Onay) tek "Onarım yöntem raporu gerekli" kutusunu işaretlerse dosyada rapor istenir;
-- yalnız o durumda onarım (ON) iş emri onaylı rapor gelene kadar bekler (YNT-1 engeli bu işarete bağlandı).
ALTER TABLE dosya ADD COLUMN IF NOT EXISTS yontem_raporu_gerekli boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN dosya.yontem_raporu_gerekli IS 'YNT-3 (0712): Teknik Müdürün keşif paketinde işaretlediği "Onarım yöntem raporu gerekli"; doluysa ON iş emri onaylı Onarım Yöntem Raporunu bekler';
-- Yürüyen işler: raporu hazırlanmış (Onayda veya Onaylı) dosyada işaret açık kalır; süreç aynen tamamlanır.
UPDATE dosya d SET yontem_raporu_gerekli = true WHERE EXISTS (SELECT 1 FROM yontem_raporu r WHERE r.dosya_ref = d.kimlik AND r.durum IN ('Onayda', 'Onaylı'));
-- Rol oryantasyonu dersleri (Teknik Müdür, Teknik Uzman) YNT-3 ile güncellenir; yeni sürüm okuma beyanı ister.
UPDATE akademi_ders SET icerik = replace(icerik, 'yapısal, kompozit, kaynak ve özel proses işlerinde Onarım Yöntem Raporunu onaylar; onaylanmamış raporla Onarım (ON) iş emri açılmaz.',
    'keşif paketi onayında gerekirse tek "Onarım yöntem raporu gerekli" kutusunu işaretler (varsayılan Gerekmez); işaretlediği dosyada Onarım Yöntem Raporunu onaylar, onaylanmamış raporla Onarım (ON) iş emri açılmaz.'),
  surum = surum + 1, degisiklik_notu = 'YNT-3 (CEO 01.01.2027): Onarım Yöntem Raporu branşa göre kendiliğinden istenmez; Teknik Müdür keşif paketinde tek kutuyla ister.'
  WHERE kod = 'AKD-ORY-R01-19' AND icerik LIKE '%yapısal, kompozit, kaynak ve özel proses işlerinde Onarım Yöntem Raporunu onaylar%';
UPDATE akademi_ders SET icerik = replace(icerik, 'Yöntem: yapısal, kompozit, kaynak ve özel proses işlerinde Onarım Yöntem Raporunu ON iş emrinden önce hazırlar',
    'Yöntem: Teknik Müdür keşif paketinde "Onarım yöntem raporu gerekli" dediyse Onarım Yöntem Raporunu ON iş emrinden önce hazırlar'),
  surum = surum + 1, degisiklik_notu = 'YNT-3 (CEO 01.01.2027): Onarım Yöntem Raporu yalnız Teknik Müdür istediğinde hazırlanır.'
  WHERE kod = 'AKD-ORY-R01-20' AND icerik LIKE '%Yöntem: yapısal, kompozit, kaynak ve özel proses işlerinde%';
