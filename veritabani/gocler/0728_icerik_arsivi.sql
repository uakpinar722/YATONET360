-- K36 T10 (CEO 01.01.2027): değişikliklerin tüm modüllere yayılması; eski akışı anlatan içerik silinmez, arşive alınır.
-- Akademi dersi ve eğitim senaryosuna arşiv alanları eklenir: arşiv tarihi, yerine geçen kayıt ve gerekçe. Arşivdeki kayıt pasiftir, kullanıcıya görünmez.
-- Pasif R00 dersleri (R01 rol yapısıyla kapanan rollerin dersleri) arşive alınır; keşif paketi ortak onayı (SDL-K11) ve elle zorluk katsayısı (ZK-1)
-- akışını anlatan üç senaryo arşive alınır, yerine yeni hasar akışı senaryosu (EGT-HSR-01, altı LGM adımı) geçer.
-- Metinlerin kendisi (ders içeriği, senaryo adımları) kurulumda veri/sablon dosyalarından güncellenir; içerik değişen derste sürüm yükselir,
-- yalnız ad değişikliği "editoryal" işaretlenir ve sürüm yükseltmez (DRS-1).
ALTER TABLE akademi_ders ADD COLUMN IF NOT EXISTS arsiv_tarihi date, ADD COLUMN IF NOT EXISTS yerine_gecen text, ADD COLUMN IF NOT EXISTS arsiv_gerekcesi text;
ALTER TABLE egitim_senaryosu ADD COLUMN IF NOT EXISTS arsiv_tarihi date, ADD COLUMN IF NOT EXISTS yerine_gecen text, ADD COLUMN IF NOT EXISTS arsiv_gerekcesi text;

UPDATE akademi_ders a SET arsiv_tarihi = DATE '2027-01-02',
  yerine_gecen = (SELECT r.kod FROM akademi_ders r WHERE r.aktif AND r.kod LIKE 'AKD-ORY-R01-%' AND r.roller && a.roller ORDER BY r.kod LIMIT 1),
  arsiv_gerekcesi = 'R00: R01 rol yapısıyla kapanan rolün dersi; eski ad ve akışları (Onayınızı Bekleyenler, İdari Talebim, Diğer Sayfalarım) anlatır.'
WHERE NOT a.aktif AND a.arsiv_tarihi IS NULL;

UPDATE egitim_senaryosu SET aktif = false, arsiv_tarihi = DATE '2027-01-02', yerine_gecen = 'EGT-HSR-01',
  arsiv_gerekcesi = CASE kod WHEN 'EGT-TK-02' THEN 'ZK-1: zorluk katsayısını program kendiliğinden yazar; Teknik Müdürün elle belirleme akışı kalktı.'
    ELSE 'SDL-K11: keşif paketinde ortak onay kalktı; yalnız Teknik Müdür onaylar.' END
WHERE kod IN ('EGT-TK-02', 'EGT-TK-03', 'EGT-TK-21') AND arsiv_tarihi IS NULL;
