-- BKD-1 A (CEO 31.12.2026, T3-119 devamı): Başlangıç Kontrolünde durdurulan iş yeniden başlatılınca Aktif'e geçmez, Başlangıç Kontrolüne döner.
-- Durdurmadan önceki statü iş emrine yazılır; yeniden başlatma (Teknik Müdür, uygunsuzluk kapanışı, acil durum kaldırma) bu statüye döner, sonra alan boşalır.
-- Boş alan eski kayıtlarda olduğu gibi Aktif sayılır.
ALTER TABLE is_emri ADD COLUMN IF NOT EXISTS durdurma_onceki_statu text CHECK (durdurma_onceki_statu IS NULL OR durdurma_onceki_statu IN ('Aktif', 'Başlangıç Kontrolünde'));
COMMENT ON COLUMN is_emri.durdurma_onceki_statu IS 'BKD-1 (0701): durdurmadan önceki statü; yeniden başlatmada bu statüye dönülür (boşsa Aktif)';
