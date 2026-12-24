-- NBT-K1 A (CEO 24.12.2026): mesai dışında kurtarma koordinatör onayını Teknik ve Operasyon Direktörü verir; Direktöre nöbet dönüş süresinde (15 dakika)
-- ulaşılamazsa onay Genel Müdür Yardımcısına çıkar. Onayı veren makam ve yükselme son zamanı operasyon kaydında tutulur.
ALTER TABLE kurtarma_operasyonu ADD COLUMN koordinator_makam text NOT NULL DEFAULT 'Teknik ve Operasyon Direktörü'
  CHECK (koordinator_makam IN ('Teknik ve Operasyon Direktörü', 'Genel Müdür Yardımcısı'));
ALTER TABLE kurtarma_operasyonu ADD COLUMN koordinator_son_zaman timestamptz;
COMMENT ON COLUMN kurtarma_operasyonu.koordinator_son_zaman IS 'NBT-K1 (0667): mesai dışında açılan operasyonda koordinatör onayının GMY''ye çıkacağı zaman.';
