-- KTR-2 (CEO 01.01.2027, iş 10): LGM elle kapsam cetveli tek Kalem Türü kullanır. 0711'den sonra Kalem Türü boş kalan eski satırlar nitelik ve bedel
-- türünden eşlenerek doldurulur (kalem_turu.ts kalemTuruTuret ile aynı kural): masraf alt türleri Masraf, kurtarma bedelleri İşçilik, diğer işçilik satırları
-- (Bakım, Keşif ve Test, Geçici / Acil Önlem, Yat Sahibi Talebi nitelikli) Onarım. Nitelik ve bedel türü değişmez; kurallar onlara bakmaya devam eder.
-- Geri dönüş için doldurulan satırlar kayda alınır.
CREATE TABLE IF NOT EXISTS goc_0716_kalem_turu (tablo text NOT NULL, kimlik uuid NOT NULL, zaman timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tablo, kimlik));
WITH d AS (
  UPDATE kapsam_satiri SET kalem_turu = CASE
      WHEN bedel_turu IN ('Malzeme', 'Nakliye', 'Masraf') THEN bedel_turu
      WHEN isin_niteligi LIKE 'Yenileme%' THEN 'Yenileme'
      WHEN bedel_turu IN ('Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri') THEN 'Masraf'
      WHEN bedel_turu IN ('Kurtarma', 'Çekme / Refakat', 'Dalgıçlık') THEN 'İşçilik'
      WHEN bedel_turu = 'İşçilik' THEN 'Onarım' END
  WHERE kalem_turu IS NULL AND bedel_turu IS NOT NULL RETURNING kimlik)
INSERT INTO goc_0716_kalem_turu (tablo, kimlik) SELECT 'kapsam_satiri', kimlik FROM d ON CONFLICT DO NOTHING;
WITH d AS (
  UPDATE fiyat_teklifi_kalemi SET kalem_turu = CASE
      WHEN bedel_turu IN ('Malzeme', 'Nakliye', 'Masraf') THEN bedel_turu
      WHEN isin_niteligi LIKE 'Yenileme%' THEN 'Yenileme'
      WHEN bedel_turu IN ('Ulaşım', 'Konaklama', 'Harcırah', 'Gümrük ve İzin Giderleri') THEN 'Masraf'
      WHEN bedel_turu IN ('Kurtarma', 'Çekme / Refakat', 'Dalgıçlık') THEN 'İşçilik'
      WHEN bedel_turu = 'İşçilik' THEN 'Onarım' END
  WHERE kalem_turu IS NULL AND bedel_turu IS NOT NULL RETURNING kimlik)
INSERT INTO goc_0716_kalem_turu (tablo, kimlik) SELECT 'fiyat_teklifi_kalemi', kimlik FROM d ON CONFLICT DO NOTHING;
COMMENT ON COLUMN kapsam_satiri.kalem_turu IS 'KTR-1 (0711), KTR-2 (0716): teklif kalem türü (karar 54); LGM elle cetvelde tek seçimdir, nitelik ve bedel türü bundan türetilir';
