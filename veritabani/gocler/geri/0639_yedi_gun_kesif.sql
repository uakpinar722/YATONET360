-- 0639 geri dönüş.
DELETE FROM sistem_parametresi WHERE kod IN ('kesif_tevkifat_pay', 'kesif_tevkifat_payda');
DELETE FROM faturasiz_is_bildirimi WHERE neden = '7 Gün Kuralı';
ALTER TABLE faturasiz_is_bildirimi DROP CONSTRAINT faturasiz_is_bildirimi_neden_check;
ALTER TABLE faturasiz_is_bildirimi ADD CONSTRAINT faturasiz_is_bildirimi_neden_check CHECK (neden IN ('Garanti', 'İptal', 'İadesiz Parça'));
