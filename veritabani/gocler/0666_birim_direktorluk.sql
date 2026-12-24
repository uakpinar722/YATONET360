-- ORG-B1 A (CEO 24.12.2026): birim yalnız direktörlüklerden oluşur. "Operasyon Müdürlüğü" ve "Teknik Müdürlük" birim olmaktan çıkar;
-- Operasyon Müdürü, Dosya Sorumlusu, Teknik Müdür, Teknik Uzman ve Saha Koordinatörü Teknik ve Operasyon Direktörlüğü birimindedir (0646 satır 59-60'taki
-- rol_sahibi_birim değerleri burada güncellenir; 0646 ve sonrasındaki göçler eski adlara dayandığı için değiştirilmez). Rol adları değişmez.
-- Bütçe kalemi rol adıyla değil birim adıyla tutulur (Üst Yönetimde rolün adı: CEO, Genel Müdür Yardımcısı). Eski değerler birim_gocu_0666 tablosunda saklanır; silme yoktur.
CREATE TABLE birim_gocu_0666 (tablo text NOT NULL, kimlik text NOT NULL, sutun text NOT NULL, eski text, PRIMARY KEY (tablo, kimlik, sutun));
COMMENT ON TABLE birim_gocu_0666 IS 'ORG-B1 (0666): birim adı taşınan kayıtların eski değerleri; geri dönüş betiği bunları yazar.';

-- 1) Roller.
INSERT INTO birim_gocu_0666 SELECT 'rol', kimlik, 'rol_sahibi_birim', rol_sahibi_birim FROM rol WHERE rol_sahibi_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');
UPDATE rol SET rol_sahibi_birim = 'Teknik ve Operasyon Direktörlüğü' WHERE rol_sahibi_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');

-- 2) Bütçe talepleri: rol adı veya eski müdürlük adı → birim adı.
INSERT INTO birim_gocu_0666 SELECT 'butce_talebi', t.kimlik::text, 'birim', t.birim FROM butce_talebi t
 WHERE t.birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük') OR EXISTS (SELECT 1 FROM rol r WHERE r.rol_adi = t.birim AND r.rol_sahibi_birim NOT IN ('Üst Yönetim', 'Dış Kullanıcı') AND r.kullanici_gruplari = 'LGM İç Rolü');
UPDATE butce_talebi t SET birim = coalesce((SELECT r.rol_sahibi_birim FROM rol r WHERE r.rol_adi = t.birim AND r.kullanici_gruplari = 'LGM İç Rolü'), 'Teknik ve Operasyon Direktörlüğü')
 WHERE t.kimlik::text IN (SELECT kimlik FROM birim_gocu_0666 WHERE tablo = 'butce_talebi');

-- 3) Kurumsal e-posta kutuları: eski müdürlük erişimi ekip rolleriyle korunur (operasyon@ Operasyon ekibi, teknik@ Teknik ekibi).
INSERT INTO birim_gocu_0666 SELECT 'eposta_kutusu', kod, 'birimler|ek_roller', array_to_string(birimler, '|') || '#' || array_to_string(ek_roller, '|') FROM eposta_kutusu
 WHERE birimler && ARRAY['Operasyon Müdürlüğü', 'Teknik Müdürlük'];
UPDATE eposta_kutusu SET
  ek_roller = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(ek_roller
    || CASE WHEN 'Operasyon Müdürlüğü' = ANY(birimler) THEN ARRAY['Operasyon Müdürü', 'Dosya Sorumlusu'] ELSE '{}' END
    || CASE WHEN 'Teknik Müdürlük' = ANY(birimler) THEN ARRAY['Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü'] ELSE '{}' END) x),
  birimler = array_remove(array_remove(birimler, 'Operasyon Müdürlüğü'), 'Teknik Müdürlük')
 WHERE birimler && ARRAY['Operasyon Müdürlüğü', 'Teknik Müdürlük'];

-- 4) Birim adı tutan açık kayıtlar.
INSERT INTO birim_gocu_0666 SELECT 'uygunsuzluk', kimlik::text, 'direktor_sorumlu_birim', direktor_sorumlu_birim FROM uygunsuzluk WHERE direktor_sorumlu_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');
UPDATE uygunsuzluk SET direktor_sorumlu_birim = 'Teknik ve Operasyon Direktörlüğü' WHERE direktor_sorumlu_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');
INSERT INTO birim_gocu_0666 SELECT 'kapsamli_kok_neden', kimlik::text, 'sorumlu_birim', sorumlu_birim FROM kapsamli_kok_neden WHERE sorumlu_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');
UPDATE kapsamli_kok_neden SET sorumlu_birim = 'Teknik ve Operasyon Direktörlüğü' WHERE sorumlu_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük');
INSERT INTO birim_gocu_0666 SELECT 'duyuru', kimlik::text, 'hedef_birimler', array_to_string(hedef_birimler, '|') FROM duyuru WHERE hedef_birimler && ARRAY['Operasyon Müdürlüğü', 'Teknik Müdürlük'];
UPDATE duyuru SET hedef_birimler = (SELECT array_agg(DISTINCT CASE WHEN x IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük') THEN 'Teknik ve Operasyon Direktörlüğü' ELSE x END) FROM unnest(hedef_birimler) x)
 WHERE hedef_birimler && ARRAY['Operasyon Müdürlüğü', 'Teknik Müdürlük'];
INSERT INTO birim_gocu_0666 SELECT 'harita_katmani', katman, 'firma_adi_gorunur', firma_adi_gorunur FROM harita_katmani WHERE firma_adi_gorunur LIKE '%Operasyon Müdürlüğü%';
UPDATE harita_katmani SET firma_adi_gorunur = replace(firma_adi_gorunur, 'Operasyon Müdürlüğü', 'Operasyon Müdürü ve Dosya Sorumlusu') WHERE firma_adi_gorunur LIKE '%Operasyon Müdürlüğü%';
