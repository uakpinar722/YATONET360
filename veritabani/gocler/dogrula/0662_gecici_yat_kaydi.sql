-- DNT-22a (0662) doğrulaması: göç işareti yerindedir; mükerrerlik kontrolü yapılmış ve kimliği tamam olan geçici yat kaydı kalmaz.
SELECT coalesce(col_description('yat'::regclass, (SELECT attnum FROM pg_attribute WHERE attrelid = 'yat'::regclass AND attname = 'gecici_kayit')), '') LIKE '%0662%'
   AND NOT EXISTS (SELECT 1 FROM yat y WHERE y.gecici_kayit
                     AND nullif(trim(y.yat_adi), '') IS NOT NULL
                     AND (y.marka_model_ref IS NOT NULL OR (nullif(trim(y.marka_diger), '') IS NOT NULL AND nullif(trim(y.model_diger), '') IS NOT NULL))
                     AND y.tam_boy_m IS NOT NULL AND nullif(trim(y.govde_malzemesi), '') IS NOT NULL AND y.govde_malzemesi <> 'Bilinmiyor' AND nullif(trim(y.tahrik_turu), '') IS NOT NULL
                     AND EXISTS (SELECT 1 FROM talep t WHERE t.yat_ref = y.kimlik AND t.mukerrerlik_sonucu IN ('Mükerrer değil', 'Ayrı olay (gerekçeli)'))) AS tamam,
  'DNT-22a: kimliği tamamlanan geçici yat kaydı kalkar' AS ad;
