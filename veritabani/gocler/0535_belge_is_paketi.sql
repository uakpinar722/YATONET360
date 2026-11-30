-- YG-606 (PKT-1: iş paketi = iş emri): belge bağlı olduğu iş emrini ve üreten kuruluşu taşır; LGM'nin ürettiği belgede üreten kuruluş boştur.
ALTER TABLE belge ADD COLUMN is_emri_ref uuid REFERENCES is_emri (kimlik), ADD COLUMN ureten_kurulus_ref uuid REFERENCES kurulus (kimlik);
CREATE INDEX belge_is_emri ON belge (is_emri_ref) WHERE is_emri_ref IS NOT NULL;
