-- CI-1, YG-1526: marka ve model tekilliği Türkçe harflerde yerel ayardan bağımsız denetlenir (tr_norm); Linux sunucusunda "AKTARIM" ile "Aktarım" aynı marka sayılır.
DROP INDEX yat_marka_model_tekil;
CREATE UNIQUE INDEX yat_marka_model_tekil ON yat_marka_model (tr_norm(marka), tr_norm(model));
DROP INDEX yat_marka_model_marka;
CREATE INDEX yat_marka_model_marka ON yat_marka_model (tr_norm(marka));
CREATE OR REPLACE FUNCTION marka_kodu_tekil() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM yat_marka_model GROUP BY tr_norm(marka) HAVING count(DISTINCT marka_kodu) > 1)
     OR EXISTS (SELECT 1 FROM yat_marka_model GROUP BY marka_kodu HAVING count(DISTINCT tr_norm(marka)) > 1) THEN
    RAISE EXCEPTION 'Marka kodu ve marka adı bire bir olmalıdır.' USING ERRCODE = '23505';
  END IF;
  RETURN NULL;
END $$;
