-- K9C-K1 (YG-1687; CEO 23.12.2026, A): "Kalite Uzmanı Ataması" görevi dosyaya Kalite Uzmanı atama iznini (dosya.ata.kalite) taşıyan Hukuk, Risk ve Uyum Direktörüne açılır.
-- R01 (0657, DNT-196) bu izni Uzmandan almıştı; kod görevi yine Kalite Uzmanına açıyordu. Açık (Bekliyor, İade Edildi) kartların sahibi Direktöre geçer.
-- Kapanmış kartlar geçmiş olarak kalır. Değişiklik is_karti üzerindeki kayıt izi tetikleyicisiyle (is_karti_iz → kayit_degisikligi) eski ve yeni sahibiyle izlenir.
UPDATE is_karti k SET sahip_rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Hukuk, Risk ve Uyum Direktörü')
 WHERE k.tur = 'Kalite Uzmanı Ataması' AND k.durum IN ('Bekliyor', 'İade Edildi')
   AND k.sahip_rol_ref = (SELECT kimlik FROM rol WHERE rol_adi = 'Kalite Uzmanı')
   AND EXISTS (SELECT 1 FROM rol WHERE rol_adi = 'Hukuk, Risk ve Uyum Direktörü');

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN is_karti.sahip_rol_ref IS 'Kartın sahibi rol. K9C-K1 (0658): Kalite Uzmanı Ataması görevi dosya.ata.kalite iznini taşıyan Hukuk, Risk ve Uyum Direktörüne açılır.';
