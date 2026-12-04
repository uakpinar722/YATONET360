-- Ramak kala bildirimine İSG Sorumlusu önlem faaliyeti atar (sorumlu, hedef tarih); karne "120 saat içinde faaliyeti atanan" bunu ölçer (V-1295 düzeltmesi).
ALTER TABLE ramak_kala ADD COLUMN onlem text, ADD COLUMN onlem_sorumlu_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN onlem_hedef_tarihi date,
  ADD COLUMN onlem_atama_zamani timestamptz, ADD COLUMN onlem_atayan_ref text REFERENCES kullanici_hesabi (kimlik),
  ADD CONSTRAINT ramak_kala_onlem_tam CHECK ((onlem_atama_zamani IS NULL) = (onlem IS NULL) AND (onlem IS NULL OR (onlem_sorumlu_ref IS NOT NULL AND onlem_hedef_tarihi IS NOT NULL)));
GRANT UPDATE ON ramak_kala TO yatonet_uygulama;
