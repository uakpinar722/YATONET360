-- F2 ek partisi (CEO 26.12.2026, AÇ-1…6).
-- AÇ-4: firma keşif iş emrini kabul ederken "Keşifte söküm veya numune alma gerekir" kutusunu işaretleyebilir (isteğe bağlı) ve kısa açıklama yazar. Beyan iş emrinde
-- tutulur; işaretliyse keşif planının izinli işlemlerine Söküm ve Numune alma girer (YG-056) ve Teknik Müdüre bilgi gider. Mevcut iş emirleri işaretsiz (false) başlar.
ALTER TABLE is_emri ADD COLUMN IF NOT EXISTS kesif_sokum_numune boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS kesif_sokum_aciklamasi text;
COMMENT ON COLUMN is_emri.kesif_sokum_numune IS 'AÇ-4 (0675): firma keşif iş emrini kabul ederken keşifte söküm veya numune alma gerektiğini beyan etti';
COMMENT ON COLUMN is_emri.kesif_sokum_aciklamasi IS 'AÇ-4 (0675): firmanın söküm veya numune alma beyanının kısa açıklaması (en çok 300 karakter)';

-- AÇ-6: "Sigortaya Gönderim Teyidi" kart türü "Dış Gönderim Teyidi" olur (ileti sigortanın yanında eksperine de gider). Mevcut kartlar silinmez, yeni ada taşınır;
-- başlıktaki tür adı da değişir, alıcı bilgisi ("Alıcı: Sigorta ve Eksper") başlıkta kalır. Görev türü eşiği ve neden metni varsa aynı ada taşınır (yeni adla kayıt yoksa).
-- Değişiklik is_karti üzerindeki kayıt izi tetikleyicisiyle eski ve yeni değeriyle izlenir.
UPDATE is_karti SET tur = 'Dış Gönderim Teyidi', baslik = replace(baslik, ' · Sigortaya Gönderim Teyidi', ' · Dış Gönderim Teyidi') WHERE tur = 'Sigortaya Gönderim Teyidi';
UPDATE gorev_turu_esigi SET tur = 'Dış Gönderim Teyidi' WHERE tur = 'Sigortaya Gönderim Teyidi' AND NOT EXISTS (SELECT 1 FROM gorev_turu_esigi x WHERE x.tur = 'Dış Gönderim Teyidi');
UPDATE neden_metni SET kart_turu = 'Dış Gönderim Teyidi' WHERE kart_turu = 'Sigortaya Gönderim Teyidi' AND NOT EXISTS (SELECT 1 FROM neden_metni x WHERE x.kart_turu = 'Dış Gönderim Teyidi');
