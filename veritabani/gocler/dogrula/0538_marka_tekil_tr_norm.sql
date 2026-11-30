SELECT position('tr_norm' in pg_get_indexdef('yat_marka_model_tekil'::regclass)) > 0 AS tamam, 'marka-model tekil indeksi tr_norm' AS ad;
SELECT position('tr_norm' in pg_get_functiondef('marka_kodu_tekil'::regproc)) > 0 AS tamam, 'marka kodu tekillik denetimi tr_norm' AS ad;
