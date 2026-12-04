-- 0579 ve 0580 tablolarına değişiklik izi.
CREATE TRIGGER piyasa_kuru_iz AFTER UPDATE OR DELETE ON piyasa_kuru FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER mobil_anlik_bildirim_iz AFTER UPDATE OR DELETE ON mobil_anlik_bildirim FOR EACH ROW EXECUTE FUNCTION kayit_iz();
