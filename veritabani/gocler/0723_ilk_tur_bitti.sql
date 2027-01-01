-- K33 (U1-020, 01.01.2027): ilk kullanım turu (Sıradaki İşlerim tanıtım balonu) kullanıcı başına bir kez gösterilir. Önceden yalnız tarayıcıda tutuluyordu;
-- yeni cihazda, gizli pencerede ya da tarayıcı verisi silinince her girişte yeniden açılıyordu. Tur bitince ya da atlanınca hesapta işaretlenir.
ALTER TABLE kullanici_hesabi ADD COLUMN IF NOT EXISTS ilk_tur_bitti boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN kullanici_hesabi.ilk_tur_bitti IS 'K33 (0723): ilk kullanım turu bitirildi ya da atlandı; tur yalnız Yardım sayfasından yeniden başlatılır';
