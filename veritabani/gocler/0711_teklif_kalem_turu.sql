-- KTR-1 (CEO 01.01.2027, karar 54): teklif kalemlerinin türü altı değerdir: Onarım, Yenileme, Malzeme, İşçilik, Nakliye, Masraf. Çözüm Ortağı fiyat teklifinde
-- her satırda Kalem Türü seçilir; tür LGM teklifine, PDF'e ve sigorta onay ekranına aynı adla taşınır. İşin niteliği ve bedel türü iç sınıflandırma olarak kalır
-- (kurallar bunlara bakar); kalem türü yoksa (eski kayıt) ekranlar türü nitelik ve bedel türünden türetir. Eski kayıtlar aynı kuralla doldurulur.
ALTER TABLE kapsam_satiri ADD COLUMN IF NOT EXISTS kalem_turu text CHECK (kalem_turu IN ('Onarım', 'Yenileme', 'Malzeme', 'İşçilik', 'Nakliye', 'Masraf'));
COMMENT ON COLUMN kapsam_satiri.kalem_turu IS 'KTR-1 (0711): teklif kalem türü (karar 54); boşsa nitelik ve bedel türünden türetilir';
ALTER TABLE fiyat_teklifi_kalemi ADD COLUMN IF NOT EXISTS kalem_turu text CHECK (kalem_turu IN ('Onarım', 'Yenileme', 'Malzeme', 'İşçilik', 'Nakliye', 'Masraf'));
COMMENT ON COLUMN fiyat_teklifi_kalemi.kalem_turu IS 'KTR-1 (0711): teklif kalem türü (karar 54); kapsam satırından gelir, boşsa nitelik ve bedel türünden türetilir';
UPDATE kapsam_satiri SET kalem_turu = CASE WHEN bedel_turu IN ('Malzeme', 'Nakliye', 'Masraf') THEN bedel_turu WHEN isin_niteligi LIKE 'Yenileme%' THEN 'Yenileme' WHEN isin_niteligi = 'Onarım' AND bedel_turu = 'İşçilik' THEN 'Onarım' END WHERE kalem_turu IS NULL;
UPDATE fiyat_teklifi_kalemi SET kalem_turu = CASE WHEN bedel_turu IN ('Malzeme', 'Nakliye', 'Masraf') THEN bedel_turu WHEN isin_niteligi LIKE 'Yenileme%' THEN 'Yenileme' WHEN isin_niteligi = 'Onarım' AND bedel_turu = 'İşçilik' THEN 'Onarım' END WHERE kalem_turu IS NULL;
