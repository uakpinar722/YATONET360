-- KTR-2 (0716) doğrulaması: bedel türü dolu olup Kalem Türü boş kalan kapsam satırı ve teklif kalemi yoktur; sütun açıklaması KTR-2'yi taşır.
SELECT NOT EXISTS (SELECT 1 FROM kapsam_satiri WHERE kalem_turu IS NULL AND bedel_turu IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM fiyat_teklifi_kalemi WHERE kalem_turu IS NULL AND bedel_turu IS NOT NULL)
   AND coalesce(col_description('kapsam_satiri'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'kapsam_satiri'::regclass AND attname = 'kalem_turu')), '') LIKE '%KTR-2 (0716)%' AS tamam, 'KTR-2: Kalem Türü boş eski satır yok' AS ad;
