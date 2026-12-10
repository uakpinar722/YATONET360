-- DNT-8: ana kayıtlara (dosya, iş emri, teklif, kuruluş, müşteri faturası, talep, yat) bağlanan yabancı anahtar sütunları indekslenir.
-- Bu sütunlar ekranlarda "dosyanın tahsilatları", "iş emrinin ilerlemeleri" gibi listelerde süzgeç olarak kullanılır; indeks yoksa
-- kayıt büyüdükçe tablo baştan sona taranır ve ana kaydın güncellenmesi bağlı tabloyu kilitler. İndeks adları dnt8_ önekiyle başlar.
DO $$
DECLARE r record; ad text;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass::text AS tablo, a.attname AS sutun
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 1
      AND c.confrelid::regclass::text IN ('dosya', 'is_emri', 'fiyat_teklifi', 'kurulus', 'musteri_faturasi', 'talep', 'yat')
      AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1])
    ORDER BY 1, 2
  LOOP
    ad := left('dnt8_' || r.tablo || '_' || r.sutun, 63);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (%I)', ad, r.tablo, r.sutun);
  END LOOP;
END $$;
