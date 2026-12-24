-- YMM-K2 (0664) geri dönüş: doğrulama sütunları kaldırılır; katalog satırları ve yatların marka_model_ref bağı yerinde kalır.
DROP INDEX IF EXISTS yat_marka_model_dogrulanan;
ALTER TABLE yat_marka_model DROP CONSTRAINT IF EXISTS yat_marka_model_dogrulama_check;
ALTER TABLE yat_marka_model DROP COLUMN IF EXISTS kaynak_url, DROP COLUMN IF EXISTS dogrulama;
