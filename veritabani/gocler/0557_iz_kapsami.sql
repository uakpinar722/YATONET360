-- YG-1109: 0553–0556 tablolarının değişiklik izi kapsamı. Tanım ve düzeltme kayıtları izlenir; ortam etiketi ve dağıtım kaydı kurulumda yalnız eklenir, uygulama hesabı değiştiremez.
CREATE TRIGGER harita_katmani_iz AFTER UPDATE OR DELETE ON harita_katmani FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER yz_oneri_duzeltme_iz AFTER UPDATE OR DELETE ON yz_oneri_duzeltme FOR EACH ROW EXECUTE FUNCTION kayit_iz();
INSERT INTO degisiklik_izi_disi (tablo, neden) VALUES ('ortam_etiketi', 'Kurulumda bir kez yazılır; uygulama hesabı yalnız okur'), ('dagitim_kaydi', 'Yalnız eklenen dağıtım kaydı; uygulama hesabı yalnız okur');
