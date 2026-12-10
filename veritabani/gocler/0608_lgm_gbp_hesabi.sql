-- CEO 10.12.2026: LGM sterlin (GBP) hesabı. Sterlin "diğer döviz" grubunda olduğundan SWIFT kodu YAPITRISFEX (EUR ve USD için YAPITRISXXX).
-- Müşteriye giden EUR ödeme bilgisi (lgm_odeme_bilgileri, BLD-32) ayrıdır ve EUR hesabı verilince girilir.
INSERT INTO sirket_bilgisi (anahtar, deger) VALUES ('lgm_hesap_gbp', 'Yapı Kredi Bankası · LİMİT GLOBAL MARİNE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ · IBAN TR50 0006 7010 0000 0105 2630 16 · SWIFT YAPITRISFEX')
  ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger;
