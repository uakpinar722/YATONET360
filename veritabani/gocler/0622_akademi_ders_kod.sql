-- EGT-1 (CEO 14.12.2026): rol oryantasyonu ve zorunlu dersler sistem içeriğidir (veri/sablon/akademi_dersleri.json); her kurulumda koduyla güncellenir.
ALTER TABLE akademi_ders ADD COLUMN kod text UNIQUE CHECK (kod IS NULL OR kod ~ '^AKD-[A-Z]{3}-[A-Z0-9-]+$');
ALTER TABLE akademi_ders ALTER COLUMN olusturan_ref DROP NOT NULL;
ALTER TABLE akademi_ders ADD CONSTRAINT akademi_ders_sahibi CHECK (kod IS NOT NULL OR olusturan_ref IS NOT NULL);
