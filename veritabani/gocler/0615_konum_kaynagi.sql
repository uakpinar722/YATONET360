-- GEO-1, GEO-2 (CEO 11.12.2026): bağlama noktası konumunun kaynağı (Otomatik: Kıyı Tesisi / Belde / İlçe Merkezi / İl Merkezi, Elle (Harita), Elle (Teyit)).
ALTER TABLE baglama_noktasi ADD COLUMN konum_kaynagi text;
UPDATE baglama_noktasi SET konum_kaynagi = 'Elle (Teyit)' WHERE enlem IS NOT NULL AND konum_kaynagi IS NULL;
