-- 0634 geri dönüş: "5. Orta Akdeniz" yeniden "5. Antalya" olur.
INSERT INTO bolge_katsayisi (bolge, katsayi, guncelleme_zamani) SELECT '5. Antalya', katsayi, guncelleme_zamani FROM bolge_katsayisi WHERE bolge = '5. Orta Akdeniz' ON CONFLICT DO NOTHING;
UPDATE bolge_katsayisi_talebi SET bolge = '5. Antalya' WHERE bolge = '5. Orta Akdeniz';
DELETE FROM bolge_katsayisi WHERE bolge = '5. Orta Akdeniz';
UPDATE komsu_bolge SET komsu = '5. Antalya' WHERE komsu = '5. Orta Akdeniz';
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.table_name, c.column_name, c.data_type FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.column_name IN ('bolge', 'bolgeler', 'hizmet_bolgeleri') AND c.table_name NOT IN ('bolge_katsayisi', 'bolge_katsayisi_talebi') LOOP
    IF r.data_type = 'ARRAY' THEN
      EXECUTE format('UPDATE %I SET %I = array_replace(%I, %L, %L) WHERE %L = ANY(%I)', r.table_name, r.column_name, r.column_name, '5. Orta Akdeniz', '5. Antalya', '5. Orta Akdeniz', r.column_name);
    ELSIF r.data_type = 'text' THEN
      EXECUTE format('UPDATE %I SET %I = %L WHERE %I = %L', r.table_name, r.column_name, '5. Antalya', r.column_name, '5. Orta Akdeniz');
    END IF;
  END LOOP;
END $$;
UPDATE deger_listesi SET aciklama = replace(aciklama, '5. Orta Akdeniz', '5. Antalya') WHERE aciklama LIKE '%5. Orta Akdeniz%';
INSERT INTO deger_listesi (liste_kodu, deger, aciklama, kaynak, sira) SELECT liste_kodu, '5. Antalya', aciklama, kaynak, sira FROM deger_listesi WHERE deger = '5. Orta Akdeniz' ON CONFLICT DO NOTHING;
DELETE FROM deger_listesi WHERE deger = '5. Orta Akdeniz';
