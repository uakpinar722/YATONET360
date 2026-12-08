-- YG-331 (İZN-1, CEO 08.12.2026): işletme izni kamu kaynağından otomatik çekilmez; Sicil Sorumlusu izin türü, no ve geçerliliğe ek olarak kaynak bağlantısını ve izin belgesini girer.
ALTER TABLE firma_tesisi ADD COLUMN izin_kaynagi text, ADD COLUMN izin_belge_ref uuid REFERENCES belge (kimlik);
