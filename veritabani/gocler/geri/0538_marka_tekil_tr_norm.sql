-- 0538 geri dönüş: tekillik yeniden lower() ile denetlenir.
DROP INDEX yat_marka_model_tekil;
CREATE UNIQUE INDEX yat_marka_model_tekil ON yat_marka_model (lower(marka), lower(model));
DROP INDEX yat_marka_model_marka;
CREATE INDEX yat_marka_model_marka ON yat_marka_model (lower(marka));
CREATE OR REPLACE FUNCTION marka_kodu_tekil() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM yat_marka_model GROUP BY lower(marka) HAVING count(DISTINCT marka_kodu) > 1)
     OR EXISTS (SELECT 1 FROM yat_marka_model GROUP BY marka_kodu HAVING count(DISTINCT lower(marka)) > 1) THEN
    RAISE EXCEPTION 'Marka kodu ve marka adı bire bir olmalıdır.' USING ERRCODE = '23505';
  END IF;
  RETURN NULL;
END $$;
