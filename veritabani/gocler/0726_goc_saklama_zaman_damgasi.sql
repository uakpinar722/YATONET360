-- K34 (YG-1380 sistem alanları): K32 göçlerinin saklama tabloları (0720, 0721, 0722) birincil anahtar taşıyor ama zaman damgası taşımıyordu; her tabloda
-- zaman damgası kuralı (api_surum testi T-YG1380) için kayıt zamanı eklenir. Var olan satırlar eklenme anının zamanını alır; saklanan veri değişmez.
ALTER TABLE karne_gocu_0720 ADD COLUMN IF NOT EXISTS kayit_zamani timestamptz NOT NULL DEFAULT now();
ALTER TABLE goc_0721_izin ADD COLUMN IF NOT EXISTS kayit_zamani timestamptz NOT NULL DEFAULT now();
ALTER TABLE karne_gocu_0722 ADD COLUMN IF NOT EXISTS kayit_zamani timestamptz NOT NULL DEFAULT now();
