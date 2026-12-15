-- CEO 15.12.2026: seyahat talebinde çıkış ile varış arasında ara duraklar (en çok 8).
ALTER TABLE seyahat_talebi ADD COLUMN duraklar text[] NOT NULL DEFAULT '{}';
