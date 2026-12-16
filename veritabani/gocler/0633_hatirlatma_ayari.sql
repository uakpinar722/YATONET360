-- CEO 16.12.2026: süresi yaklaşan iş ve toplantı için ekran ortasında hatırlatma kutusu; kullanıcı açar/kapatır ve ne kadar önce hatırlatılacağını ayarlar.
-- Boş (NULL) varsayılan demektir: açık, toplantıya 15 dakika, işin son tarihine 120 dakika kala.
ALTER TABLE kullanici_hesabi ADD COLUMN hatirlatma_ayari jsonb CHECK (hatirlatma_ayari IS NULL OR (jsonb_typeof(hatirlatma_ayari) = 'object'
  AND jsonb_typeof(hatirlatma_ayari -> 'acik') = 'boolean'
  AND (hatirlatma_ayari ->> 'toplantiDk')::int BETWEEN 5 AND 120
  AND (hatirlatma_ayari ->> 'isDk')::int BETWEEN 15 AND 1440));
