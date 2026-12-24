-- DNT-22a (YG-023, YG-214; alan sözlüğü yat.gecici_kayit: "kimlik tamamlanınca kaldırılır"): her yeni yat geçici kayıt açılıyor, işareti kaldıran işlem
-- yoktu; teklif "Onaya Gönder" geçici yat kaydında durduğundan hiçbir yeni yatın teklifi onaya gidemiyordu. Kod artık işareti iki koşul birlikte
-- sağlanınca kaldırır (yat_arayuz.ts yatGeciciKaydiKaldir): yatın ihbarında mükerrerlik kontrolü yapılmış ve ihbar bu yat kaydıyla sürüyor
-- (Mükerrer değil veya gerekçeli ayrı olay) ve kimlik alanları tamam (ad, marka/model: listedeki model ya da "Diğer"/"Bilinmiyor" ile yazılmış
-- marka ve model, boy, gövde malzemesi, tahrik). "Diğer" modelin Teknik Müdür onayını beklemesi yat kaydını geçici tutmaz (YG-2229).
-- Bu göç aynı kuralı mevcut kayıtlara bir kez uygular. Değişiklik yat üzerindeki kayıt izi tetikleyicisiyle (yat_iz → kayit_degisikligi) izlenir.
-- Yeniden çalıştırmada koşulu sağlayan geçici kayıt kalmadığından hiçbir şey değişmez (idempotent).
UPDATE yat y SET gecici_kayit = false, guncelleme_zamani = now()
 WHERE y.gecici_kayit
   AND nullif(trim(y.yat_adi), '') IS NOT NULL
   AND (y.marka_model_ref IS NOT NULL OR (nullif(trim(y.marka_diger), '') IS NOT NULL AND nullif(trim(y.model_diger), '') IS NOT NULL))
   AND y.tam_boy_m IS NOT NULL AND nullif(trim(y.govde_malzemesi), '') IS NOT NULL AND y.govde_malzemesi <> 'Bilinmiyor' AND nullif(trim(y.tahrik_turu), '') IS NOT NULL
   AND EXISTS (SELECT 1 FROM talep t WHERE t.yat_ref = y.kimlik AND t.mukerrerlik_sonucu IN ('Mükerrer değil', 'Ayrı olay (gerekçeli)'));

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN yat.gecici_kayit IS 'Geçici yat kaydı (YG-023). DNT-22a (0662): mükerrerlik kontrolü yapılmış ve kimlik (ad, marka/model, boy, gövde malzemesi, tahrik) tamamlanmışsa kalkar; geçici kayıtla teklif onaya gönderilmez (YG-214).';
