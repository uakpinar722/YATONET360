-- 0675 geri dönüş: söküm ve numune beyanı sütunları kaldırılır (keşif planlarına eklenmiş izinli işlemler yerinde kalır); kart türü eski adına döner (kayıt silinmez).
ALTER TABLE is_emri DROP COLUMN IF EXISTS kesif_sokum_numune, DROP COLUMN IF EXISTS kesif_sokum_aciklamasi;
UPDATE is_karti SET tur = 'Sigortaya Gönderim Teyidi', baslik = replace(baslik, ' · Dış Gönderim Teyidi', ' · Sigortaya Gönderim Teyidi') WHERE tur = 'Dış Gönderim Teyidi';
UPDATE gorev_turu_esigi SET tur = 'Sigortaya Gönderim Teyidi' WHERE tur = 'Dış Gönderim Teyidi' AND NOT EXISTS (SELECT 1 FROM gorev_turu_esigi x WHERE x.tur = 'Sigortaya Gönderim Teyidi');
UPDATE neden_metni SET kart_turu = 'Sigortaya Gönderim Teyidi' WHERE kart_turu = 'Dış Gönderim Teyidi' AND NOT EXISTS (SELECT 1 FROM neden_metni x WHERE x.kart_turu = 'Sigortaya Gönderim Teyidi');
