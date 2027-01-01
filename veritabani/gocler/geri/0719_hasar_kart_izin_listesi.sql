-- 0719 geri dönüş: izin listesi işareti kaldırılır (bütün kartlar eskisi gibi Bugün'e düşer).
DROP INDEX IF EXISTS is_karti_bugun_disi;
ALTER TABLE is_karti DROP COLUMN IF EXISTS bugun_disi;
