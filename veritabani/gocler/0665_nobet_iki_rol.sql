-- NBT-1 (CEO 24.12.2026): nöbette yalnız iki nöbetçi rolü vardır: Nöbetçi Dosya Sorumlusu ve Nöbetçi Teknik Uzman. Operasyon Müdürü ve Teknik Müdür nöbet tutmaz.
-- 15 dakikada dönülmeyen çağrı Genel Müdür Yardımcısına, ona ulaşılamazsa CEO'ya çıkar (acil_ek.ts NOBET_ZINCIR).
-- Kaldırılan katmanların (Operasyon Müdürü, Teknik Müdür ve eski adları) vardiyaları silinmez; "aktif" işareti kaldırılarak pasife alınır.
-- Pasif vardiya nöbetçi aramasında, takvimde, kapasitede ve iş görünümünde dikkate alınmaz. Yeni aktif vardiya yalnız Dosya Sorumlusu, Teknik Uzman ve BT katmanında olabilir.
ALTER TABLE nobet_vardiyasi ADD COLUMN IF NOT EXISTS aktif boolean NOT NULL DEFAULT true;
UPDATE nobet_vardiyasi SET aktif = false WHERE katman IN ('Operasyon Müdürü', 'Teknik Müdür', 'Operasyon Yöneticisi', 'Teknik Yönetici');
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_aktif_katman_check CHECK (NOT aktif OR katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'BT'));
COMMENT ON COLUMN nobet_vardiyasi.aktif IS 'NBT-1 (0665): false ise vardiya pasiftir (kaldırılan nöbet katmanı); nöbetçi aramasında kullanılmaz, kayıt silinmez.';
-- Dönülmemiş ve kaldırılan katmanda bekleyen nöbet çağrıları yeni zincirin ikinci kademesine (Genel Müdür Yardımcısı) aktarılır.
UPDATE nobet_cagrisi SET sorumlu_rol = 'Genel Müdür Yardımcısı', sorumlu_ref = NULL, kademe = 1 WHERE donus_zamani IS NULL AND sorumlu_rol IN ('Operasyon Müdürü', 'Teknik Müdür');
