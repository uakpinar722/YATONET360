-- K32 (CEO 01.01.2027, SDL-4; U1 denetimi): hasar dosyası kart izin listesi. Hasar onarımı dosyasında LGM kullanıcısının Bugün ekranına yalnız izin listesindeki
-- kart türleri düşer (6 ana adım, G1–G9 koşullu adımları, karar kaydına bağlı onaylar ve program hatası istisnaları). Listede olmayan kart Bugün'e düşmez,
-- bildirim ve "iş kime gitti" iletisi gitmez, kapanışı bekletmez; dosya sayfasında bilgi satırı olarak kalır (is_motoru.ts HASAR_IZINLI).
ALTER TABLE is_karti ADD COLUMN IF NOT EXISTS bugun_disi boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN is_karti.bugun_disi IS 'K32 (0719): hasar dosyası kart izin listesi dışındaki kart; Bugün ekranına ve bildirime düşmez, dosya sayfasında bilgi satırıdır';
CREATE INDEX IF NOT EXISTS is_karti_bugun_disi ON is_karti (bugun_disi) WHERE bugun_disi;
