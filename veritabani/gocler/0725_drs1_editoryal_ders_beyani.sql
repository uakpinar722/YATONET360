-- DRS-1 A (CEO 01.01.2027, karar 115): yalnız editoryal değişiklik (ekran adı düzeltmesi) ders sürümünü yükseltip yeniden beyan istememelidir.
-- 0714 (İdari Talebim / Diğer Sayfalarım → Kurumsal Hizmetler) ve 0717 (Diğer Sayfalarım → Görev Alanı Sayfaları) ile sürümü yükselen derslerden, 0714 öncesi metne göre
-- yalnız bu ad değişikliklerini içeren 15 rol oryantasyonu dersinde önceki sürüm beyanı güncel sürüm için de geçerli sayılır (en çok iki sürüm geriye; ikisi de editoryal).
-- İçeriği gerçekten değişen dersler (AKD-ZOR-01 WhatsApp pazarlama kanalı, AKD-ZOR-04 Bugün ekran yapısı, AKD-ORY-R01-03/04/05 acil ödeme istisnası,
-- R01-17/19/20/21, AKD-SEC-09) yeniden beyan istemeye devam eder. Eklenen beyanlar sabit zamanla işaretlenir (geri dönüş bu işarete göre kaldırır).
INSERT INTO akademi_beyan (ders_ref, surum, personel_ref, beyan_zamani)
SELECT d.kimlik, d.surum, b.personel_ref, TIMESTAMPTZ '2027-01-01 23:59:59+03'
FROM akademi_ders d
JOIN LATERAL (SELECT x.personel_ref, max(x.surum) m FROM akademi_beyan x WHERE x.ders_ref = d.kimlik GROUP BY x.personel_ref) b ON b.m < d.surum AND b.m >= d.surum - 2
WHERE d.aktif AND d.kod IN ('AKD-ORY-R01-01','AKD-ORY-R01-02','AKD-ORY-R01-06','AKD-ORY-R01-07','AKD-ORY-R01-08','AKD-ORY-R01-09','AKD-ORY-R01-10','AKD-ORY-R01-11','AKD-ORY-R01-12','AKD-ORY-R01-13','AKD-ORY-R01-14','AKD-ORY-R01-15','AKD-ORY-R01-16','AKD-ORY-R01-18','AKD-ORY-R01-22')
ON CONFLICT (ders_ref, surum, personel_ref) DO NOTHING;
COMMENT ON COLUMN akademi_beyan.beyan_zamani IS 'DRS-1 (0725): 2027-01-01 23:59:59+03 zamanlı beyanlar, editoryal sürüm yükseltmesinde önceki beyanın geçerli sayıldığı kayıtlardır (karar 115)';
