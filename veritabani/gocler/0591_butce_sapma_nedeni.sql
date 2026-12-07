-- YG-961 (V-1300): kapanış bütçesinde ±%5 dışı sapmaya neden türü (İç Neden / Dış Neden) ve açıklama girilir; karne dış nedenli sapmayı ayrı gösterir.
ALTER TABLE dosya_butcesi ADD COLUMN sapma_nedeni_turu text CHECK (sapma_nedeni_turu IN ('İç Neden', 'Dış Neden')), ADD COLUMN sapma_nedeni text, ADD COLUMN sapma_nedeni_giren_ref text REFERENCES kullanici_hesabi (kimlik),
  ADD CONSTRAINT dosya_butcesi_sapma_nedeni CHECK ((sapma_nedeni_turu IS NULL) = (sapma_nedeni IS NULL));
