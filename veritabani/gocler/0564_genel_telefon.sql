-- CEO 03.12.2026: kurumsal hat (genel telefon, ŞB-1). 7/24 Destek Hattı numarası ayrıca verilecek.
INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('genel_telefon', '+90 850 303 54 63') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger;
