-- CEO 16.12.2026: "5. Antalya" bölgesi ayrı kalır, adı "5. Orta Akdeniz" olur (il adı yerine bölge adı). Bölgeye bağlı tüm kayıtlar yeni ada taşınır.
INSERT INTO bolge_katsayisi (bolge, katsayi, guncelleme_zamani) SELECT '5. Orta Akdeniz', katsayi, guncelleme_zamani FROM bolge_katsayisi WHERE bolge = '5. Antalya' ON CONFLICT DO NOTHING;
UPDATE bolge_katsayisi_talebi SET bolge = '5. Orta Akdeniz' WHERE bolge = '5. Antalya';
DELETE FROM bolge_katsayisi WHERE bolge = '5. Antalya';
UPDATE komsu_bolge SET komsu = '5. Orta Akdeniz' WHERE komsu = '5. Antalya';
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.table_name, c.column_name, c.data_type FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.column_name IN ('bolge', 'bolgeler', 'hizmet_bolgeleri') AND c.table_name NOT IN ('bolge_katsayisi', 'bolge_katsayisi_talebi') LOOP
    IF r.data_type = 'ARRAY' THEN
      EXECUTE format('UPDATE %I SET %I = array_replace(%I, %L, %L) WHERE %L = ANY(%I)', r.table_name, r.column_name, r.column_name, '5. Antalya', '5. Orta Akdeniz', '5. Antalya', r.column_name);
    ELSIF r.data_type = 'text' THEN
      EXECUTE format('UPDATE %I SET %I = %L WHERE %I = %L', r.table_name, r.column_name, '5. Orta Akdeniz', r.column_name, '5. Antalya');
    END IF;
  END LOOP;
END $$;
UPDATE deger_listesi SET aciklama = replace(aciklama, '5. Antalya', '5. Orta Akdeniz') WHERE aciklama LIKE '%5. Antalya%';
INSERT INTO deger_listesi (liste_kodu, deger, aciklama, kaynak, sira) SELECT liste_kodu, '5. Orta Akdeniz', aciklama, kaynak, sira FROM deger_listesi WHERE deger = '5. Antalya' ON CONFLICT DO NOTHING;
DELETE FROM deger_listesi WHERE deger = '5. Antalya';
