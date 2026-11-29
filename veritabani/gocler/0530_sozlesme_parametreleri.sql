-- YG-733: sözleşmede taraflarla doldurulan [●] alanları ve SLA gibi tablolar ekranda parametre olarak tutulur; değişiklikler değişiklik izinde kalır.
ALTER TABLE sozlesme_kaydi ADD COLUMN parametreler jsonb NOT NULL DEFAULT '{"alanlar": [], "tablolar": []}'::jsonb;
