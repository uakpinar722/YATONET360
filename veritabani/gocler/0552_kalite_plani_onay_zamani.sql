-- YG-960, YG-961 (KR-6): kalite planının (FR-KLT-014) onaylandığı an; sistem alanıdır, durum Onaylı olunca tetikleyiciyle yazılır.
ALTER TABLE kalite_plani ADD COLUMN onay_zamani timestamptz;
CREATE OR REPLACE FUNCTION kalite_plani_onay_damgala() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.durum = 'Onaylı' AND NEW.onay_zamani IS NULL AND (TG_OP = 'INSERT' OR OLD.durum IS DISTINCT FROM 'Onaylı') THEN NEW.onay_zamani := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER kalite_plani_onay_zamani BEFORE INSERT OR UPDATE ON kalite_plani FOR EACH ROW EXECUTE FUNCTION kalite_plani_onay_damgala();
