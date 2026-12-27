-- 0680 geri dönüş: Sigorta Brokeri / Acentesi tarafındaki "İlerleme özetini almak istiyor" işareti kaldırılır; özet yeniden yalnız yat sahibine, sigortaya ve eksperine gider.
-- Taraf kaydı ve işaretin iz kayıtları silinmez.
ALTER TABLE dosya_tarafi DROP COLUMN IF EXISTS ilerleme_ozeti_ister;
