-- SGB-1, T3-009 (CEO 29.12.2026): sigorta / eksper dış gönderiminin nasıl ulaştığı. E-posta adresi yoksa yazı yalnız sigorta portalına düşer ("Yalnız Portal");
-- adres varsa e-postayla da gider ("E-posta ve Portal"). Durum Gönderildi kalır (teklif ve süre akışı aynı); LGM ekranı ulaşma kanalını gösterir.
ALTER TABLE sigorta_gonderim ADD COLUMN IF NOT EXISTS teslim_kanali text CHECK (teslim_kanali IN ('E-posta ve Portal', 'Yalnız Portal'));
UPDATE sigorta_gonderim SET teslim_kanali = CASE WHEN alici IS NULL OR btrim(alici) = '' THEN 'Yalnız Portal' ELSE 'E-posta ve Portal' END WHERE durum = 'Gönderildi' AND teslim_kanali IS NULL;
COMMENT ON COLUMN sigorta_gonderim.teslim_kanali IS 'SGB-1 (0694): gönderilen yazının ulaştığı kanal; adres yoksa Yalnız Portal';
