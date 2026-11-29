-- YG-1271: saha fotoğrafı uygulama içi kamerayla çekilir; çekim zamanı (sunucu saati) ve konum yükleme anında yazılır ve sonradan değiştirilemez.
ALTER TABLE belge_surum ADD COLUMN kamera_cekimi boolean NOT NULL DEFAULT false, ADD COLUMN cekim_zamani timestamptz, ADD COLUMN cekim_enlem numeric(9,6) CHECK (cekim_enlem BETWEEN -90 AND 90), ADD COLUMN cekim_boylam numeric(9,6) CHECK (cekim_boylam BETWEEN -180 AND 180);
CREATE FUNCTION belge_cekim_kilidi() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.kamera_cekimi, OLD.cekim_zamani, OLD.cekim_enlem, OLD.cekim_boylam) IS DISTINCT FROM (NEW.kamera_cekimi, NEW.cekim_zamani, NEW.cekim_enlem, NEW.cekim_boylam) THEN
    RAISE EXCEPTION 'Fotoğrafın çekim zamanı ve konumu değiştirilemez.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER belge_cekim_kilidi BEFORE UPDATE ON belge_surum FOR EACH ROW EXECUTE FUNCTION belge_cekim_kilidi();
