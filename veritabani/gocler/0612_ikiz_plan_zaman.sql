-- 0611 düzeltmesi (CI, T-YG1380): her tablo zaman damgası taşır; ikiz görev planına oluşturma zamanı eklenir.
ALTER TABLE ikiz_gorev_plani ADD COLUMN olusturma_zamani timestamptz NOT NULL DEFAULT now();
