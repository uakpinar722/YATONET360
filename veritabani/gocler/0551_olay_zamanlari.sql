-- YG-960, YG-961 (KR-3): karne göstergelerinin ölçümü için olay zamanları. Sistem alanıdır, kullanıcıya gösterilmez; olay anında tetikleyiciyle yazılır.
-- Tedarikçinin sipariş yanıtı (kabul veya ret), hakedişin doğrulanması (doğrulama veya ret), firmanın ilk aktivasyonu ve aktivasyondan sonraki ilk kısıtlama/askı.
ALTER TABLE tedarik_siparisi ADD COLUMN tedarikci_yanit_zamani timestamptz;
ALTER TABLE hakedis ADD COLUMN dogrulama_zamani timestamptz;
ALTER TABLE kurulus ADD COLUMN aktivasyon_zamani timestamptz, ADD COLUMN ilk_kisitlama_zamani timestamptz;

CREATE OR REPLACE FUNCTION olay_zamani_damgala() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'tedarik_siparisi' THEN
    IF NEW.tedarikci_kabul IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.tedarikci_kabul IS DISTINCT FROM NEW.tedarikci_kabul) THEN NEW.tedarikci_yanit_zamani := now(); END IF;
  ELSIF TG_TABLE_NAME = 'hakedis' THEN
    IF NEW.dogrulayan_ref IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.dogrulayan_ref IS NULL) AND NEW.dogrulama_zamani IS NULL THEN NEW.dogrulama_zamani := now(); END IF;
  ELSIF TG_TABLE_NAME = 'kurulus' THEN
    IF NEW.ag_statusu = 'Aktif' AND NEW.aktivasyon_zamani IS NULL AND (TG_OP = 'INSERT' OR OLD.ag_statusu IS DISTINCT FROM 'Aktif') THEN NEW.aktivasyon_zamani := now(); END IF;
    IF NEW.ag_statusu IN ('Kısıtlı', 'Geçici Askıda', 'Askıda') AND NEW.aktivasyon_zamani IS NOT NULL AND NEW.ilk_kisitlama_zamani IS NULL AND TG_OP = 'UPDATE' AND OLD.ag_statusu = 'Aktif' THEN NEW.ilk_kisitlama_zamani := now(); END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tedarik_siparisi_olay_zamani BEFORE INSERT OR UPDATE ON tedarik_siparisi FOR EACH ROW EXECUTE FUNCTION olay_zamani_damgala();
CREATE TRIGGER hakedis_olay_zamani BEFORE INSERT OR UPDATE ON hakedis FOR EACH ROW EXECUTE FUNCTION olay_zamani_damgala();
CREATE TRIGGER kurulus_olay_zamani BEFORE INSERT OR UPDATE ON kurulus FOR EACH ROW EXECUTE FUNCTION olay_zamani_damgala();
