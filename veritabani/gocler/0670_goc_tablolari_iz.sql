-- 0670: 0666 ve 0668 göçlerinin eski değer tabloları sistem alanı kuralına (YG-1380) ve değişiklik izine (YG-1109) uyar.
ALTER TABLE birim_gocu_0666 ADD COLUMN IF NOT EXISTS olusturma_zamani timestamptz NOT NULL DEFAULT now();
ALTER TABLE karne_gocu_0668 ADD COLUMN IF NOT EXISTS olusturma_zamani timestamptz NOT NULL DEFAULT now();
DROP TRIGGER IF EXISTS birim_gocu_0666_iz ON birim_gocu_0666;
CREATE TRIGGER birim_gocu_0666_iz AFTER UPDATE OR DELETE ON birim_gocu_0666 FOR EACH ROW EXECUTE FUNCTION kayit_iz();
DROP TRIGGER IF EXISTS karne_gocu_0668_iz ON karne_gocu_0668;
CREATE TRIGGER karne_gocu_0668_iz AFTER UPDATE OR DELETE ON karne_gocu_0668 FOR EACH ROW EXECUTE FUNCTION kayit_iz();
