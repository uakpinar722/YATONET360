-- CEO 07.12.2026: İhbar Alındı (FR-OPS-016) 7/24 Destek Hattı satırının e-postası operasyon@ kutusudur (K-219/K-222 kurumsal kutular).
INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('operasyon_eposta', 'operasyon@limitglobalmarine.com.tr') ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger;
