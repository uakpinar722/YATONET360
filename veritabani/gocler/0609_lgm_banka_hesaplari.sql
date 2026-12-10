-- HSP-1 (CEO 10.12.2026): LGM banka hesapları. Teklifler EUR bazındadır, ödeme TL, EUR, USD veya GBP hesabından herhangi birine yapılabilir;
-- tüm hesaplar programda bilgi olarak tutulur ve fiyat teklifi belgesinin altında gösterilir. Hesap adı UNV-1 gereği "MARINE".
-- Yapı Kredi SWIFT: EUR ve USD YAPITRISXXX, diğer dövizler (GBP, TL) YAPITRISFEX. QNB SWIFT kodu bildirilmediğinden boştur.
CREATE TABLE lgm_banka_hesabi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banka text NOT NULL CHECK (length(trim(banka)) > 0),
  para_birimi text NOT NULL CHECK (para_birimi IN ('EUR', 'USD', 'GBP', 'TL')),
  iban text NOT NULL UNIQUE CHECK (iban ~ '^TR[0-9]{24}$'),
  swift text CHECK (swift IS NULL OR swift ~ '^[A-Z0-9]{8}([A-Z0-9]{3})?$'),
  hesap_adi text NOT NULL,
  sira integer NOT NULL DEFAULT 100,
  aktif boolean NOT NULL DEFAULT true,
  guncelleyen_ref text REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON lgm_banka_hesabi TO yatonet_uygulama;
INSERT INTO lgm_banka_hesabi (banka, para_birimi, iban, swift, hesap_adi, sira) VALUES
  ('Yapı Kredi Bankası', 'EUR', 'TR290006701000000102403446', 'YAPITRISXXX', 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 10),
  ('Yapı Kredi Bankası', 'USD', 'TR450006701000000102452628', 'YAPITRISXXX', 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 20),
  ('Yapı Kredi Bankası', 'GBP', 'TR500006701000000105263016', 'YAPITRISFEX', 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 30),
  ('Yapı Kredi Bankası', 'TL', 'TR890006701000000102455619', 'YAPITRISFEX', 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 40),
  ('QNB', 'EUR', 'TR910011100000000169565055', NULL, 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 50),
  ('QNB', 'USD', 'TR690011100000000169564966', NULL, 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 60),
  ('QNB', 'GBP', 'TR210011100000000169565151', NULL, 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 70),
  ('QNB', 'TL', 'TR180011100000000169564623', NULL, 'LİMİT GLOBAL MARINE DENİZCİLİK ONARIM VE TEKNİK HİZMETLER SANAYİ VE TİCARET LİMİTED ŞİRKETİ', 80);
-- 0608'deki tek GBP alanı bu tabloya taşındı.
DELETE FROM sirket_bilgisi WHERE anahtar = 'lgm_hesap_gbp';
-- DH-1 (CEO 10.12.2026): 7/24 Destek Hattı yazımı.
UPDATE sirket_bilgisi SET deger = '+90 552 446 0 546' WHERE anahtar = 'destek_hatti';
