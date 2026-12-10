-- 0609 düzeltmesi (CI koruma testleri): LGM banka hesabı tablosuna değişiklik izi (YG-1109) ve bilgi sınıfı (YG-1177) eklenir.
ALTER TABLE lgm_banka_hesabi ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Kurumsal' CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
CREATE TRIGGER lgm_banka_hesabi_iz AFTER UPDATE OR DELETE ON lgm_banka_hesabi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
