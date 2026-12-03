-- CEO 03.12.2026: 7/24 Destek Hattı (ŞB-2). Onaylı karşılama ve bildirim metinlerindeki [telefon] alanı, giriş ekranı ve destek düğmesi bu numarayı kullanır.
INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('destek_hatti', '+90 552 446 05 46') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger;
