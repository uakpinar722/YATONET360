-- YG-045 (CEO 30.11.2026, VAR-204 sonrası): LGM personelinde hedef süre atama anından başlar; kartın kişiye atandığı an tutulur. Devirde süre yeni kişinin atama anından, aynı uzunlukla yeniden başlar.
ALTER TABLE is_karti ADD COLUMN atama_zamani timestamptz;
UPDATE is_karti SET atama_zamani = olusturma_zamani;
ALTER TABLE is_karti ALTER COLUMN atama_zamani SET DEFAULT now(), ALTER COLUMN atama_zamani SET NOT NULL;
