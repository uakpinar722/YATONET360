-- ORG-B1 (0666) doğrulaması: saklama tablosu yerinde; rol ve bütçe kayıtlarında eski müdürlük adı ve rol adıyla tutulan birim kalmamıştır.
SELECT to_regclass('birim_gocu_0666') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM rol WHERE rol_sahibi_birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük'))
   AND NOT EXISTS (SELECT 1 FROM butce_talebi WHERE birim IN ('Operasyon Müdürlüğü', 'Teknik Müdürlük'))
   AND NOT EXISTS (SELECT 1 FROM eposta_kutusu WHERE birimler && ARRAY['Operasyon Müdürlüğü', 'Teknik Müdürlük']) AS tamam,
  'ORG-B1: birim yalnız direktörlüklerden oluşur' AS ad;
