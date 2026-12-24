-- S7 (kılavuz yürüyüşü): yanlış açılan taslak kontrol listesi Dosya Sorumlusu veya listeyi açan kişi tarafından gerekçeyle iptal edilir; kayıt silinmez, durumu İptal olur ve Teslim kapısını kilitlemez.
ALTER TABLE kontrol_listesi_kaydi DROP CONSTRAINT kontrol_listesi_kaydi_statu_check;
ALTER TABLE kontrol_listesi_kaydi ADD CONSTRAINT kontrol_listesi_kaydi_statu_check CHECK (statu IN ('Taslak', 'Tamamlandı', 'İptal'));
ALTER TABLE kontrol_listesi_kaydi ADD COLUMN IF NOT EXISTS iptal_gerekcesi text, ADD COLUMN IF NOT EXISTS iptal_eden_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN IF NOT EXISTS iptal_zamani timestamptz;
ALTER TABLE kontrol_listesi_kaydi ADD CONSTRAINT kontrol_listesi_kaydi_iptal_check CHECK (statu <> 'İptal' OR (iptal_gerekcesi IS NOT NULL AND iptal_eden_ref IS NOT NULL AND iptal_zamani IS NOT NULL));
COMMENT ON COLUMN kontrol_listesi_kaydi.iptal_gerekcesi IS 'S7 (0671): taslak listeyi iptal edenin gerekçesi.';
-- Durum sözlüğü: İptal her kayıt türünde aynı anlamı taşır; Taslaktan İptale geçiş izinlidir.
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'kontrol_listesi_kaydi', 'İptal', coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = 'İptal' ORDER BY x.kayit_turu LIMIT 1), 'Kayıt sonuçlanmadan geçersiz kılındı; sonuç doğurmaz.'),
  'Onaylanmamış (Taslak) liste Dosya Sorumlusu veya listeyi açan kişi tarafından gerekçe yazılarak iptal edilince; kayıt silinmez', 'Son durum; değişmez', 'Dosya Sorumlusu', '{}'::text[], true, false, NULL, NULL
ON CONFLICT DO NOTHING;
UPDATE durum_sozlugu SET izinli_gecisler = ARRAY['Tamamlandı', 'İptal']::text[], cikis_kosulu = 'Tüm maddeler yanıtlanıp hazırlayan dışında biri onaylayınca Tamamlandı; yanlış açıldıysa gerekçeyle İptal'
  WHERE kayit_turu = 'kontrol_listesi_kaydi' AND durum = 'Taslak' AND NOT ('İptal' = ANY(izinli_gecisler));
