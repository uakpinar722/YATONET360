-- DGV-1 (CEO 24.12.2026): doğan görev kartı kaynak iletinin kodunu (BLD/ONY) taşır; kaynak iş gerçekleşince kart kendiliğinden kapanır, başlıkta iç kod yazılmaz.
ALTER TABLE is_karti ADD COLUMN IF NOT EXISTS kaynak_kod text;
COMMENT ON COLUMN is_karti.kaynak_kod IS 'DGV-1 (0669): doğan görevin kaynak ileti kodu (ör. BLD-68); kullanıcıya gösterilmez.';
UPDATE is_karti SET kaynak_kod = substring(baslik FROM '· (\S+) Sonrası Görev$') WHERE tur = 'Doğan Görev' AND kaynak_kod IS NULL AND baslik ~ '· \S+ Sonrası Görev$';
