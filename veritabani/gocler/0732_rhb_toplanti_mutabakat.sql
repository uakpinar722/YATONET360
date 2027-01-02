-- K42 RHB (CEO 02.01.2027, karar 128): rol rehberi kararlarının programa yansıması.
-- RHB-1: Haftalık Operasyon Toplantısı (TPL-02) her Pazartesi 10:00. Planlama formu bu türde tarih ve saati varsayılan olarak bir sonraki Pazartesi 10:00 önerir.
-- RHB-2: aylık sigorta mutabakatına itiraz süresi 10 iş günü (önceden 8 takvim günü). Süre gönderim gününden itibaren iş günüyle sayılır (is_gunu_ekle; Pazar ve resmî tatil sayılmaz).
-- RHB-3: Yıllık Gözden Geçirme (TPL-05) Mart ayında; olağan genel kurul hesap dönemi sonundan itibaren 3 ay içinde (TTK 617/1). Planlama formu Mart'ı önerir; GENEL-KURUL uyum takvim görevi Mart'ta açılır, son tarih 31 Mart.
-- Kayıt silinmez; yalnız tanım metni ve parametre değeri değişir.
UPDATE toplanti_katalogu SET siklik = 'Haftalık (her Pazartesi 10:00)' WHERE kod = 'TPL-02' AND siklik = 'Haftalık';
UPDATE toplanti_katalogu SET siklik = 'Yıllık (Mart ayında)' WHERE kod = 'TPL-05' AND siklik = 'Yıllık';
UPDATE sistem_parametresi SET deger = 10, aciklama = 'Sigorta mutabakat raporu itiraz süresi (iş günü; RHB-2, karar 128)' WHERE kod = 'mutabakat_itiraz_gun' AND deger = 8;
