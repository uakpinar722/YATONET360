-- KYR-1 (CEO 15.12.2026): bir firma birden çok kayıt rolü taşıyabilir (ör. Çözüm Ortağı + Tedarikçi, Tesis + Çözüm Ortağı).
-- kayit_rolu ana roldür (sicil numarası ve ilk sınıflama); ek roller ek_kayit_rolleri'nde tutulur. Rol denetimleri kayit_rolleri (ana + ek) üzerinden yapılır.
ALTER TABLE kurulus ADD COLUMN ek_kayit_rolleri text[] NOT NULL DEFAULT '{}'
  CHECK (ek_kayit_rolleri <@ ARRAY['Çözüm Ortağı', 'Tedarikçi', 'Tesis']::text[] AND NOT (kayit_rolu = ANY (ek_kayit_rolleri)));
ALTER TABLE kurulus ADD COLUMN kayit_rolleri text[] GENERATED ALWAYS AS (ARRAY[kayit_rolu] || ek_kayit_rolleri) STORED;
CREATE INDEX kurulus_kayit_rolleri ON kurulus USING gin (kayit_rolleri);
