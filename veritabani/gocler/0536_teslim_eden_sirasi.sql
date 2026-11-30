-- YG-1434: teslimi yapan (sıra: Teknik Uzman, yoksa Saha Sorumlusu, o da yoksa Çözüm Ortağı ekip lideri) ve teslimi sistemde başlatan ayrı tutulur.
ALTER TABLE teslim_kaydi ADD COLUMN teslim_eden_rolu text CHECK (teslim_eden_rolu IN ('Teknik Uzman', 'Saha Sorumlusu', 'Çözüm Ortağı Ekip Lideri')), ADD COLUMN baslatan_ref text REFERENCES kullanici_hesabi (kimlik);
