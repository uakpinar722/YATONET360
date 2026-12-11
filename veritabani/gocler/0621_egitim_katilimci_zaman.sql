-- SIM-2 düzeltme: katılımcı tablosu zaman damgası taşır (YG-1380).
ALTER TABLE egitim_oturum_katilimci ADD COLUMN olusturma_zamani timestamptz NOT NULL DEFAULT now();
