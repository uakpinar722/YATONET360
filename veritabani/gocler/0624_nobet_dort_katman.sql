-- NBT-1 (CEO 14.12.2026): nöbet dört katmandır: Dosya Sorumlusu → Operasyon Yöneticisi, Teknik Uzman → Teknik Yönetici (eski tek "Yönetici" katmanı kalkar).
-- Mevcut "Yönetici" vardiyaları kişinin rolüne göre ayrılır: teknik (Teknik Yönetici, Teknik Müdür Yardımcısı) → Teknik Yönetici, diğerleri → Operasyon Yöneticisi.
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT nobet_vardiyasi_katman_check;
UPDATE nobet_vardiyasi v SET katman = CASE WHEN EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = v.kullanici_ref AND r.rol_adi IN ('Teknik Yönetici', 'Teknik Müdür Yardımcısı'))
  THEN 'Teknik Yönetici' ELSE 'Operasyon Yöneticisi' END WHERE katman = 'Yönetici';
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_katman_check CHECK (katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Operasyon Yöneticisi', 'Teknik Yönetici', 'BT'));
-- Teknik taraf iletimindeki "Yönetici" yalnız teknik yönetici nöbetiydi.
UPDATE nobet_teknik_taraf SET vardiyalar = (SELECT jsonb_agg(CASE WHEN e->>'katman' = 'Yönetici' THEN jsonb_set(e, '{katman}', '"Teknik Yönetici"') ELSE e END) FROM jsonb_array_elements(vardiyalar) e)
  WHERE vardiyalar::text LIKE '%"Yönetici"%';
