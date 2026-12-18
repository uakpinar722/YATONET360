-- 0641 geri dönüş.
DROP TABLE IF EXISTS alacak_duzeltmesi;
ALTER TABLE musteri_faturasi DROP COLUMN IF EXISTS acik_eur;
ALTER TABLE musteri_faturasi DROP COLUMN IF EXISTS dusulen_eur;
