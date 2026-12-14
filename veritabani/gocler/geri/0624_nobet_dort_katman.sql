-- 0624 geri dönüş: iki yönetici katmanı tek "Yönetici" katmanında birleşir.
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT nobet_vardiyasi_katman_check;
UPDATE nobet_vardiyasi SET katman = 'Yönetici' WHERE katman IN ('Operasyon Yöneticisi', 'Teknik Yönetici');
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_katman_check CHECK (katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Yönetici', 'BT'));
UPDATE nobet_teknik_taraf SET vardiyalar = (SELECT jsonb_agg(CASE WHEN e->>'katman' = 'Teknik Yönetici' THEN jsonb_set(e, '{katman}', '"Yönetici"') ELSE e END) FROM jsonb_array_elements(vardiyalar) e)
  WHERE vardiyalar::text LIKE '%"Teknik Yönetici"%';
