-- BLG-3 (0692) doğrulaması: onarım iş emri kuralı işlevi vardır ve onarım iş emri olmadan Kontrol veya Teslim aşamasında Aktif dosya kalmamıştır.
SELECT to_regprocedure('onarim_is_emri_var(uuid)') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dosya d WHERE d.statu = 'Aktif' AND d.asama IN ('Kontrol', 'Teslim')
     AND NOT EXISTS (SELECT 1 FROM is_emri e WHERE e.dosya_ref = d.kimlik AND e.is_emri_turu <> 'KN' AND e.statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti'))) AS tamam,
  'BLG-3: onarım iş emri olmadan Kontrol veya Teslim aşamasında dosya yok' AS ad;
