-- KRT-3 (CEO 01.01.2027, uygulayıcı bildirimi): kartela 2026.2'ye üç işçilik kalemi. Tutarlar MALİYET (EUR); satış bandı ±%15 kendiliğinden hesaplanır.
-- Kodlar mevcut düzende aynı tali branşın sıradaki numarasıdır; kaynak dosya veri/kartela_2026_2.tsv aynı satırları taşır (kurulum eşitlemesi silmez).
-- Sürüm henüz yüklenmemişse (boş kurulum) kalemler kaynak dosyadan gelir; burada yalnız kurulu sistemde eklenir. Var olan koda dokunulmaz.
INSERT INTO kartela_kalemi (kod, surum, ana_brans, alt_brans, tali_brans, islem, birim, maliyet_eur)
SELECT t.kod, '2026.2', t.ana, t.alt, t.tali, t.islem, 'adet', t.maliyet
FROM (VALUES
  ('AKU-01.02.01-02', 'Akü ve enerji depolama', 'Şarj cihazı ve evirici', 'Şarj cihazları ve enerji kaynaklarıyla uyum', 'Akü şarj cihazı değişimi (işçilik)', 75.00),
  ('AKU-01.02.02-02', 'Akü ve enerji depolama', 'Şarj cihazı ve evirici', 'Evirici çıkışı, atlama hattı ve yük aktarımı', 'Evirici (inverter) değişimi (işçilik)', 95.00),
  ('TAHRIK-01.03.01-03', 'Şanzıman, şaft ve pervane sistemi', 'Kıç borusu, yatak ve salmastra', 'Pervane braketi ve su yağlamalı yatak', 'Şaft yatağı (yatak kovanı) değişimi (işçilik)', 180.00)
) AS t(kod, ana, alt, tali, islem, maliyet)
WHERE EXISTS (SELECT 1 FROM kartela_surumu WHERE surum = '2026.2')
ON CONFLICT DO NOTHING;

-- Aramada "yatak" yazınca "yatağı" geçen kalemler de bulunur (ISA-1 eş anlamlı; Türkçe ünsüz yumuşaması).
INSERT INTO islem_es_anlami (terim, karsilik) VALUES ('yatak', 'yatağı') ON CONFLICT DO NOTHING;
