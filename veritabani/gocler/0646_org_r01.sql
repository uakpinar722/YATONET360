-- R01 (CEO 19.12.2026): organizasyon sadeleşti; 6 direktörlük / 48 rol → 4 direktörlük / 22 rol (veri/roller.tsv).
-- Her yeni rol için eski gruptan bir temsilci rol yeniden adlandırılır (kimlik korunur); gruptaki diğer eski roller rol_durumu = 'Kapalı' olur.
-- Hiçbir kayıt silinmez: geçmiş ve bitmiş kayıtlar (biten iş kartları, eski onay adımları, denetim izi) eski rol kimliğiyle kalır; yalnız canlı referanslar taşınır.
-- ONAY YETKİSİ İSTİSNASI: uzmanlar onay/karar vermez; kaldırılan müdürün onay/karar yetkisi ilgili Direktöre geçer (onay zinciri, onay izni, karar makamı).
-- Temiz kurulumda roller göçlerden sonra yüklendiği için rol satırları yoktur; rol tablosuna bağlı adımlar boş geçer, ad bazlı tanımlar (ikiz plan, karne, e-posta kutuları) yazılır.

-- 1) Eşleme: eski rol → yeni rol (uzman eşlemesi), onay/karar makamı (Direktör), müdür kademesi mi, temsilci mi.
CREATE TEMP TABLE r01_esleme (eski text PRIMARY KEY, yeni text NOT NULL, direktor text NOT NULL, mudur boolean NOT NULL, temsilci boolean NOT NULL) ON COMMIT DROP;
INSERT INTO r01_esleme (eski, yeni, direktor, mudur, temsilci) VALUES
  ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Ticari İşler Direktörü', 'Ticari İşler Direktörü', true, false), -- bağlama göre: firma, sicil, statü, kapsama → Strateji ve Paydaş İlişkileri Direktörü (r01_bt)
  ('Risk ve Kalite Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Hukuk, Risk ve Uyum Direktörü', true, false),
  ('Hukuk ve Uyum Direktörü', 'Hukuk, Risk ve Uyum Direktörü', 'Hukuk, Risk ve Uyum Direktörü', true, true),
  ('Strateji ve Kurumsal Gelişim Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', 'Strateji ve Paydaş İlişkileri Direktörü', true, true),
  ('Muhasebe ve Finans Müdürü', 'Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('Muhasebe ve Finans Müdür Yardımcısı', 'Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('Muhasebe ve Finans Yöneticisi', 'Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', 'Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörü', false, true),
  ('İnsan Kaynakları Müdürü', 'İnsan Kaynakları Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('İnsan Kaynakları Sorumlusu', 'İnsan Kaynakları Uzmanı', 'Ticari İşler Direktörü', false, true),
  ('İdari İşler Müdürü', 'İdari İşler Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('İdari İşler Sorumlusu', 'İdari İşler Uzmanı', 'Ticari İşler Direktörü', false, true),
  ('Bilgi İşlem Müdürü', 'Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('Bilgi İşlem Müdür Yardımcısı', 'Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü', true, false),
  ('Sistem Yöneticisi', 'Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü', false, true),
  ('Bilgi İşlem Destek Sorumlusu', 'Bilgi İşlem Uzmanı', 'Ticari İşler Direktörü', false, false),
  ('Firma Yönetimi Müdürü', 'Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', true, false),
  ('Firma Yönetimi Müdür Yardımcısı', 'Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', true, false),
  ('Firma Yönetimi Yöneticisi', 'Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', true, false),
  ('Sicil Sorumlusu', 'Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', false, true),
  ('Kalite Müdürü', 'Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', true, false),
  ('Kalite Müdür Yardımcısı', 'Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', true, false),
  ('Kalite Yöneticisi', 'Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', true, false),
  ('Kalite Uzmanı (Kalite Kontrolör)', 'Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', false, true),
  ('İSG Sorumlusu', 'Risk Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', false, false),
  ('İç Denetim Müdürü', 'Risk Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', true, false),
  ('İç Denetçi', 'Risk Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', false, true),
  ('Müşteri ve Paydaş İlişkileri Müdürü', 'Müşteri ve Paydaş Gelişim Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', true, false),
  ('Müşteri ve Paydaş İlişkileri Müdür Yardımcısı', 'Müşteri ve Paydaş Gelişim Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü', true, true),
  ('Operasyon Müdür Yardımcısı', 'Operasyon Müdürü', 'Operasyon Müdürü', false, false),
  ('Operasyon Yöneticisi', 'Operasyon Müdürü', 'Operasyon Müdürü', false, false),
  ('Teknik Müdür Yardımcısı', 'Teknik Müdür', 'Teknik Müdür', false, false),
  ('Teknik Yönetici', 'Teknik Müdür', 'Teknik Müdür', false, false),
  ('Saha Sorumlusu', 'Saha Koordinatörü', 'Teknik Müdür', false, true),
  ('Tedarik Yönetimi Müdürü', 'Tedarik Uzmanı', 'Teknik ve Operasyon Direktörü', true, false),
  ('Tedarik Müdür Yardımcısı', 'Tedarik Uzmanı', 'Teknik ve Operasyon Direktörü', true, false),
  ('Tedarik Yöneticisi', 'Tedarik Uzmanı', 'Teknik ve Operasyon Direktörü', true, false),
  ('Tedarik Sorumlusu', 'Tedarik Uzmanı', 'Teknik ve Operasyon Direktörü', false, true);

-- R01 rol yapısı (veri/roller.tsv ile aynı): ad, birim, kademe (kurulum.ts kademeBul ile uyumlu).
CREATE TEMP TABLE r01_rol (ad text PRIMARY KEY, birim text NOT NULL, kademe text NOT NULL, sira integer NOT NULL) ON COMMIT DROP;
INSERT INTO r01_rol VALUES
  ('CEO', 'Üst Yönetim', 'CEO', 1), ('CEO Asistanı', 'Üst Yönetim', 'CEO Asistanı', 2), ('Genel Müdür Yardımcısı', 'Üst Yönetim', 'Genel Müdür Yardımcısı', 3),
  ('Ticari İşler Direktörü', 'Ticari İşler Direktörlüğü', 'Direktör', 4), ('Muhasebe ve Finans Uzmanı', 'Ticari İşler Direktörlüğü', 'Uzman', 5),
  ('İnsan Kaynakları Uzmanı', 'Ticari İşler Direktörlüğü', 'Uzman', 6), ('İdari İşler Uzmanı', 'Ticari İşler Direktörlüğü', 'Uzman', 7), ('Bilgi İşlem Uzmanı', 'Ticari İşler Direktörlüğü', 'Uzman', 8),
  ('Hukuk, Risk ve Uyum Direktörü', 'Hukuk, Risk ve Uyum Direktörlüğü', 'Direktör', 9), ('Hukuk ve Uyum Uzmanı', 'Hukuk, Risk ve Uyum Direktörlüğü', 'Uzman', 10),
  ('Risk Uzmanı', 'Hukuk, Risk ve Uyum Direktörlüğü', 'Uzman', 11), ('Kalite Uzmanı', 'Hukuk, Risk ve Uyum Direktörlüğü', 'Uzman', 12),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Strateji ve Paydaş İlişkileri Direktörlüğü', 'Direktör', 13), ('Müşteri ve Paydaş Gelişim Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörlüğü', 'Uzman', 14),
  ('Paydaş Yönetimi Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörlüğü', 'Uzman', 15),
  ('Teknik ve Operasyon Direktörü', 'Teknik ve Operasyon Direktörlüğü', 'Direktör', 16), ('Operasyon Müdürü', 'Operasyon Müdürlüğü', 'Müdür', 17), ('Dosya Sorumlusu', 'Operasyon Müdürlüğü', 'Uygulama', 18),
  ('Teknik Müdür', 'Teknik Müdürlük', 'Müdür', 19), ('Teknik Uzman', 'Teknik Müdürlük', 'Uygulama', 20), ('Saha Koordinatörü', 'Teknik Müdürlük', 'Uygulama', 21),
  ('Tedarik Uzmanı', 'Teknik ve Operasyon Direktörlüğü', 'Uzman', 22);

-- Birim eşlemesi (rol_sahibi_birim ve birim adı tutan metinler).
CREATE TEMP TABLE r01_birim (eski text PRIMARY KEY, yeni text NOT NULL) ON COMMIT DROP;
INSERT INTO r01_birim VALUES
  ('Muhasebe ve Finans Müdürlüğü', 'Ticari İşler Direktörlüğü'), ('İnsan Kaynakları Müdürlüğü', 'Ticari İşler Direktörlüğü'), ('İdari İşler Müdürlüğü', 'Ticari İşler Direktörlüğü'),
  ('Bilgi İşlem Müdürlüğü', 'Ticari İşler Direktörlüğü'), ('Bilgi Teknolojileri ve Firma Yönetimi Direktörlüğü', 'Ticari İşler Direktörlüğü'),
  ('Firma Yönetimi Müdürlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'), ('Müşteri ve Paydaş İlişkileri Müdürlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('Strateji ve Kurumsal Gelişim Direktörlüğü', 'Strateji ve Paydaş İlişkileri Direktörlüğü'),
  ('Kalite Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'), ('İç Denetim Müdürlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'), ('Risk ve Kalite Direktörlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'),
  ('Hukuk ve Uyum Direktörlüğü', 'Hukuk, Risk ve Uyum Direktörlüğü'), ('Tedarik Yönetimi Müdürlüğü', 'Teknik ve Operasyon Direktörlüğü');

-- Bilgi Teknolojileri ve Firma Yönetimi Direktörü bağlam ayrımı: firma, çözüm ortağı, sicil, statü, askı, kapsama → Strateji ve Paydaş İlişkileri Direktörü; diğerleri (bilgi işlem) → Ticari İşler Direktörü.
CREATE OR REPLACE FUNCTION pg_temp.r01_bt(baglam text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN coalesce(baglam, '') ~* '(firma|çözüm ortağ|çözüm ortak|Çözüm Ortağ|Çözüm Ortak|cozum ortag|cozum ortak|sicil|statü|statu|askı|aski|kapsama|kuruluş|kurulus|paydaş|kabul|karne|aday|bölgesel)' THEN 'Strateji ve Paydaş İlişkileri Direktörü' ELSE 'Ticari İşler Direktörü' END $$;
-- DNT-201 (YG-3131): "kapsam" yalnız "kapsama" (firma kapsama raporu) olarak aranır, bilgi güvenliği kapsamı paydaş sayılmaz; "Çözüm Ortakları" biçimi yakalanır.
-- Serbest metinde iki konu birlikte geçiyorsa (firma/paydaş ve bilgi işlem/güvenlik) iki Direktör birlikte yazılır (r01_bt_metin); rol kimliği tek makam ister, r01_bt ile ayrılır.
CREATE OR REPLACE FUNCTION pg_temp.r01_bt_metin(baglam text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN pg_temp.r01_bt(baglam) = 'Strateji ve Paydaş İlişkileri Direktörü' AND coalesce(baglam, '') ~* '(bilgi işlem|bilgi güvenli|Bilgi Güvenli|bilgi teknoloji|siber)'
    THEN 'Strateji ve Paydaş İlişkileri Direktörü ile Ticari İşler Direktörü' ELSE pg_temp.r01_bt(baglam) END $$;
-- Rol adı eşlemesi: onay = true ise müdür kademesinin onay/karar yetkisi Direktöre gider (ONAY YETKİSİ İSTİSNASI).
CREATE OR REPLACE FUNCTION pg_temp.r01_ad(ad text, onay boolean DEFAULT false, baglam text DEFAULT NULL) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN ad = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü' THEN pg_temp.r01_bt(baglam)
    ELSE coalesce((SELECT CASE WHEN onay AND e.yeni <> e.direktor THEN e.direktor ELSE e.yeni END FROM r01_esleme e WHERE e.eski = ad), (SELECT b.yeni FROM r01_birim b WHERE b.eski = ad), ad) END $$;
-- Dizi eşlemesi: sıra korunur, yinelenen ad tekleşir.
CREATE OR REPLACE FUNCTION pg_temp.r01_dizi(d text[], onay boolean DEFAULT false, baglam text DEFAULT NULL) RETURNS text[] LANGUAGE sql STABLE AS $$
  SELECT coalesce(array_agg(x ORDER BY n), '{}') FROM (SELECT DISTINCT ON (pg_temp.r01_ad(a, onay, baglam)) pg_temp.r01_ad(a, onay, baglam) x, n FROM unnest(d) WITH ORDINALITY u(a, n) ORDER BY pg_temp.r01_ad(a, onay, baglam), n) s $$;
-- Serbest metindeki yalın rol adları (liste biçimi): uzun adlar önce değiştirilir.
CREATE OR REPLACE FUNCTION pg_temp.r01_metin(t text) RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE r record; s text := t;
BEGIN
  IF s IS NULL THEN RETURN NULL; END IF;
  FOR r IN SELECT eski, yeni FROM (SELECT eski, CASE WHEN eski = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü' THEN pg_temp.r01_bt_metin(t) ELSE yeni END yeni FROM r01_esleme UNION ALL SELECT eski, yeni FROM r01_birim) x ORDER BY length(eski) DESC LOOP
    -- Yalnız yalın ad (ardından harf gelmeyen) değişir; ekli biçimler (ör. "...Müdürüne") olduğu gibi kalır.
    s := regexp_replace(s, '(^|[^[:alpha:]])' || regexp_replace(r.eski, '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g') || '(?![[:alpha:]])', '\1' || r.yeni, 'g');
  END LOOP;
  RETURN s;
END $$;

-- 2) Roller: temsilci yeniden adlandırılır (kimlik korunur).
UPDATE rol r SET rol_adi = e.yeni FROM r01_esleme e
 WHERE r.rol_adi = e.eski AND e.temsilci AND NOT EXISTS (SELECT 1 FROM rol x WHERE x.rol_adi = e.yeni);
-- Rol tablosu doluysa (mevcut kurulum) eksik kalan R01 rolü yeni kimlikle eklenir; temiz kurulumda kurulum.ts roller.tsv'den ekler.
INSERT INTO rol (kimlik, rol_adi, rol_sahibi_birim, kademe, kullanici_gruplari, katalog_rolu)
SELECT 'ROL-' || lpad(((SELECT max(substr(kimlik, 5)::int) FROM rol) + row_number() OVER (ORDER BY y.sira))::text, 3, '0'), y.ad, y.birim, y.kademe, 'LGM İç Rolü', true
  FROM r01_rol y WHERE EXISTS (SELECT 1 FROM rol) AND NOT EXISTS (SELECT 1 FROM rol x WHERE x.rol_adi = y.ad);
UPDATE rol r SET rol_sahibi_birim = y.birim, kademe = y.kademe, rol_durumu = 'Aktif' FROM r01_rol y WHERE r.rol_adi = y.ad;
UPDATE rol SET ayricalikli_rol = true WHERE rol_adi = 'Bilgi İşlem Uzmanı'; -- Sistem Yöneticisinin ayrıcalığı (YG-1007)
UPDATE rol r SET rol_durumu = 'Kapalı' FROM r01_esleme e WHERE r.rol_adi = e.eski;

-- Kimlik eşlemesi: kapanan rol → yeni rol (uzman) ve onay makamı (Direktör).
CREATE TEMP TABLE r01_kimlik ON COMMIT DROP AS
SELECT o.kimlik eski_ref, e.eski, e.mudur, n.kimlik yeni_ref, d.kimlik onay_ref
  FROM r01_esleme e JOIN rol o ON o.rol_adi = e.eski JOIN rol n ON n.rol_adi = e.yeni JOIN rol d ON d.rol_adi = e.direktor;
ALTER TABLE r01_kimlik ADD PRIMARY KEY (eski_ref);
-- Bağlamlı kimlik: BT ve Firma Yönetimi Direktörü bağlama göre ayrılır; onay = true ise Direktör.
CREATE OR REPLACE FUNCTION pg_temp.r01_ref(ref text, onay boolean DEFAULT false, baglam text DEFAULT NULL) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce((SELECT CASE WHEN k.eski = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü' THEN (SELECT kimlik FROM rol WHERE rol_adi = pg_temp.r01_bt(baglam))
    WHEN onay AND (k.mudur OR k.yeni_ref <> k.onay_ref) THEN k.onay_ref ELSE k.yeni_ref END FROM r01_kimlik k WHERE k.eski_ref = ref), ref) $$;

-- 3) Rol atamaları: kapanan roldeki etkin atama yeni role etkin atama olarak açılır, eski atama kapanır (silinmez).
--    Aynı kişinin birden çok eski rolü aynı yeni role iniyorsa tek atama açılır (Olağan > Asıl > Geçici Vekil > İkiz Görev).
--    Bilgi Teknolojileri ve Firma Yönetimi Direktörü ataması Ticari İşler Direktörüne geçer (bilgi işlem ve idari roller İKZ-2'de bu Direktördedir).
CREATE TEMP TABLE r01_atama ON COMMIT DROP AS
SELECT DISTINCT ON (a.kullanici_ref, k.yeni_ref) a.kullanici_ref, k.yeni_ref, a.atama_turu, a.atayan_ref, a.onaylayan_ref, a.izin_dogrulandi,
       coalesce((SELECT array_agg(DISTINCT pg_temp.r01_ref(x)) FROM unnest(a.bagli_roller) x), '{}') bagli
  FROM rol_atamasi a JOIN r01_kimlik k ON k.eski_ref = a.rol_ref
 WHERE a.atama_durumu = 'Aktif' AND (a.bitis_tarihi IS NULL OR a.bitis_tarihi >= current_date)
 ORDER BY a.kullanici_ref, k.yeni_ref, array_position(ARRAY['Olağan', 'Asıl', 'Geçici Vekil', 'İkiz Görev'], a.atama_turu);
UPDATE rol_atamasi a SET atama_durumu = 'Kapalı', bitis_tarihi = greatest(a.baslangic_tarihi, current_date)
  FROM r01_kimlik k WHERE k.eski_ref = a.rol_ref AND a.atama_durumu IN ('Aktif', 'Askıda');
-- Önce ikiz ve vekil atamaları, sonra asıl sahipler (asıl sahip gelince aynı roldeki ikiz/vekil ataması tetikleyiciyle kapanır; ROL-2).
INSERT INTO rol_atamasi (kullanici_ref, rol_ref, baslangic_tarihi, atayan_ref, onaylayan_ref, atama_durumu, izin_dogrulandi, atama_turu, bagli_roller)
SELECT t.kullanici_ref, t.yeni_ref, current_date, t.atayan_ref, t.onaylayan_ref, 'Aktif', coalesce(t.izin_dogrulandi, false), t.atama_turu, t.bagli
  FROM r01_atama t
 WHERE NOT EXISTS (SELECT 1 FROM rol_atamasi x WHERE x.kullanici_ref = t.kullanici_ref AND x.rol_ref = t.yeni_ref AND (x.atama_durumu = 'Aktif' OR x.baslangic_tarihi = current_date))
 ORDER BY t.atama_turu IN ('Olağan', 'Asıl'), t.kullanici_ref
ON CONFLICT DO NOTHING;
-- Kalan etkin atamalardaki bağlı roller (ikinci sahip) yeni kimliklere çevrilir.
UPDATE rol_atamasi a SET bagli_roller = (SELECT coalesce(array_agg(DISTINCT pg_temp.r01_ref(x)), '{}') FROM unnest(a.bagli_roller) x)
 WHERE a.atama_durumu = 'Aktif' AND a.bagli_roller && (SELECT array_agg(eski_ref) FROM r01_kimlik);

-- 4) Etkin vekâletler yeni role taşınır.
UPDATE vekalet v SET rol_ref = pg_temp.r01_ref(v.rol_ref, false, 'bilgi işlem') WHERE v.durum = 'Aktif' AND v.rol_ref IN (SELECT eski_ref FROM r01_kimlik);

-- 5) İzinler: eski rollerin izinleri birleşir. ONAY YETKİSİ İSTİSNASI: bir izin o gruptan yalnız müdür kademesinde ise ve onay/karar/kabul/serbest bırakma/statü/askı izniyse Direktöre gider;
--    aynı izin gruptaki uygulama rolünde de varsa uzmana gider.
INSERT INTO rol_izni (rol_ref, izin, bolgeler, dosya_durumlari, gecerlilik_bitis)
SELECT DISTINCT ON (hedef, i.izin) hedef, i.izin, i.bolgeler, i.dosya_durumlari, i.gecerlilik_bitis
  FROM (SELECT i.*, CASE WHEN k.eski = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü' THEN pg_temp.r01_ref(k.eski_ref, true, i.izin)
                          WHEN k.mudur AND i.izin ~ '(onay|karar|kabul|serbest|statu|aski)'
                           AND NOT EXISTS (SELECT 1 FROM rol_izni j JOIN r01_kimlik u ON u.eski_ref = j.rol_ref WHERE j.izin = i.izin AND u.yeni_ref = k.yeni_ref AND NOT u.mudur)
                          THEN k.onay_ref ELSE k.yeni_ref END hedef
          FROM rol_izni i JOIN r01_kimlik k ON k.eski_ref = i.rol_ref) i
 WHERE NOT EXISTS (SELECT 1 FROM rol_izni_kaldirilan x WHERE x.rol_ref = i.hedef AND x.izin = i.izin)
 ORDER BY hedef, i.izin
ON CONFLICT DO NOTHING;
-- Onaylı talep ile kaldırılan izin, yeni rolde başka bir eski rolden gelmiyorsa yeni rolde de kaldırılmış sayılır (YG-996).
INSERT INTO rol_izni_kaldirilan (rol_ref, izin, talep_ref, zaman)
SELECT DISTINCT ON (k.yeni_ref, x.izin) k.yeni_ref, x.izin, x.talep_ref, x.zaman FROM rol_izni_kaldirilan x JOIN r01_kimlik k ON k.eski_ref = x.rol_ref
 WHERE NOT EXISTS (SELECT 1 FROM rol_izni i WHERE i.rol_ref = k.yeni_ref AND i.izin = x.izin)
ON CONFLICT DO NOTHING;

-- 6) Bekleyen iş kartları: onay zinciri Direktöre (müdür kademesi ve uzman adımı), aynı role inen ardışık adımlar tekleşir; görev ve işlem kartının sahibi yeni role geçer.
DO $$
DECLARE c record; yeni text[]; eski_kademe int; yeni_kademe int; onceki text; i int; r text;
BEGIN
  FOR c IN SELECT kimlik, tur, zincir, kademe FROM is_karti WHERE durum IN ('Bekliyor', 'İade Edildi') AND zincir && (SELECT coalesce(array_agg(eski_ref), '{}') FROM r01_kimlik) LOOP
    yeni := '{}'; onceki := NULL; yeni_kademe := 0; eski_kademe := c.kademe;
    FOR i IN 1 .. coalesce(cardinality(c.zincir), 0) LOOP
      r := pg_temp.r01_ref(c.zincir[i], true, c.tur);
      IF onceki IS DISTINCT FROM r THEN yeni := yeni || r; onceki := r; END IF;
      IF i - 1 = eski_kademe THEN yeni_kademe := cardinality(yeni) - 1; END IF;
    END LOOP;
    UPDATE is_karti SET zincir = yeni, kademe = least(yeni_kademe, greatest(cardinality(yeni) - 1, 0)) WHERE kimlik = c.kimlik;
  END LOOP;
END $$;
UPDATE is_karti k SET sahip_rol_ref = pg_temp.r01_ref(k.sahip_rol_ref, k.tur ~* '(onay|karar|kabul|serbest|statü|askı|itiraz)', k.tur || ' ' || coalesce(k.baslik, ''))
 WHERE k.durum IN ('Bekliyor', 'İade Edildi') AND k.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE is_karti k SET ust_rol_ref = pg_temp.r01_ref(k.ust_rol_ref, true, k.tur || ' ' || coalesce(k.baslik, ''))
 WHERE k.durum IN ('Bekliyor', 'İade Edildi') AND k.ust_rol_ref IN (SELECT eski_ref FROM r01_kimlik);

-- 7) Tanım tabloları (rol kimliğiyle): periyodik işler, bildirim kuralı, kilit rol, ücret bandı, modül sahipliği, görev ayrılığı, hizmet hesapları.
UPDATE periyodik_is p SET sahip_rol_ref = pg_temp.r01_ref(p.sahip_rol_ref, false, p.ad) WHERE p.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
INSERT INTO bildirim_kurali (rol_ref, tekrar_dakika, sessiz_baslangic, sessiz_bitis, birlestir, guncelleyen_ref, guncelleme_zamani)
SELECT DISTINCT ON (pg_temp.r01_ref(b.rol_ref)) pg_temp.r01_ref(b.rol_ref), b.tekrar_dakika, b.sessiz_baslangic, b.sessiz_bitis, b.birlestir, b.guncelleyen_ref, b.guncelleme_zamani
  FROM bildirim_kurali b WHERE b.rol_ref IN (SELECT eski_ref FROM r01_kimlik) ORDER BY pg_temp.r01_ref(b.rol_ref), b.guncelleme_zamani DESC
ON CONFLICT DO NOTHING;
INSERT INTO kilit_rol (rol_ref, ekleyen, zaman)
SELECT DISTINCT pg_temp.r01_ref(k.rol_ref, true), k.ekleyen, k.zaman FROM kilit_rol k WHERE k.rol_ref IN (SELECT eski_ref FROM r01_kimlik)
ON CONFLICT DO NOTHING;
INSERT INTO ucret_bandi (rol_ref, alt_tl, ust_tl, giren_ref, zaman)
SELECT pg_temp.r01_ref(u.rol_ref), min(u.alt_tl), max(u.ust_tl), (array_agg(u.giren_ref ORDER BY u.zaman DESC))[1], max(u.zaman)
  FROM ucret_bandi u WHERE u.rol_ref IN (SELECT eski_ref FROM r01_kimlik) GROUP BY pg_temp.r01_ref(u.rol_ref)
ON CONFLICT DO NOTHING;
UPDATE modul_sahipligi m SET sahip_rol_ref = pg_temp.r01_ref(m.sahip_rol_ref, true, m.modul) WHERE m.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
INSERT INTO rol_cakisma (rol_a, rol_b, neden)
SELECT DISTINCT pg_temp.r01_ref(c.rol_a), pg_temp.r01_ref(c.rol_b), c.neden FROM rol_cakisma c
 WHERE (c.rol_a IN (SELECT eski_ref FROM r01_kimlik) OR c.rol_b IN (SELECT eski_ref FROM r01_kimlik)) AND pg_temp.r01_ref(c.rol_a) <> pg_temp.r01_ref(c.rol_b)
ON CONFLICT DO NOTHING;
-- YG-1037: teknik kabulü yapan kalite kontrolünü doğrulayamaz (Teknik Uzman × Kalite Uzmanı).
INSERT INTO rol_cakisma (rol_a, rol_b, neden)
SELECT a.kimlik, b.kimlik, 'Teknik kabul ile kalite doğrulaması aynı kişide olamaz' FROM rol a, rol b WHERE a.rol_adi = 'Teknik Uzman' AND b.rol_adi = 'Kalite Uzmanı'
ON CONFLICT DO NOTHING;
UPDATE hizmet_hesabi_envanteri h SET sahip_rol_ref = pg_temp.r01_ref(h.sahip_rol_ref, false, 'bilgi işlem') WHERE h.durum IN ('Aktif', 'Askıda') AND h.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE rol r SET sahip_rol_ref = pg_temp.r01_ref(r.sahip_rol_ref) WHERE r.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik);

-- 8) Kişiye özel onay limitleri: uzmana inen rolde onay yetkisi kalmaz (Geçmiş); Operasyon ve Teknik Müdüre inen limit yeni role taşınır.
INSERT INTO onay_yetkisi (kullanici_ref, rol_ref, limit_eur, gerekce, durum, tanimlayan_ref, zaman)
SELECT DISTINCT ON (o.kullanici_ref, k.yeni_ref) o.kullanici_ref, k.yeni_ref, o.limit_eur, o.gerekce || ' (R01: ' || k.eski || ' rolünden taşındı)', 'Yürürlükte', o.tanimlayan_ref, now()
  FROM onay_yetkisi o JOIN r01_kimlik k ON k.eski_ref = o.rol_ref JOIN rol n ON n.kimlik = k.yeni_ref
 WHERE o.durum = 'Yürürlükte' AND n.kademe IN ('Müdür', 'Direktör')
   AND NOT EXISTS (SELECT 1 FROM onay_yetkisi x WHERE x.kullanici_ref = o.kullanici_ref AND x.rol_ref = k.yeni_ref AND x.durum = 'Yürürlükte')
 ORDER BY o.kullanici_ref, k.yeni_ref, o.limit_eur DESC;
UPDATE onay_yetkisi o SET durum = 'Geçmiş', bitis_zamani = now() WHERE o.durum = 'Yürürlükte' AND o.rol_ref IN (SELECT eski_ref FROM r01_kimlik);

-- 9) Açık talepler ve kayıtlar (sonuçlanmamış): yeni role veya karar makamına taşınır.
UPDATE erisim_talebi t SET rol_ref = pg_temp.r01_ref(t.rol_ref, false, 'bilgi işlem') WHERE t.talep_asamasi IN ('Başvuru', 'İş Onayı', 'Teknik Atama', 'İade Edildi') AND t.rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE erisim_talebi t SET veri_sahibi_rol_ref = pg_temp.r01_ref(t.veri_sahibi_rol_ref, true) WHERE t.talep_asamasi IN ('Başvuru', 'İş Onayı', 'Teknik Atama', 'İade Edildi') AND t.veri_sahibi_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE erisim_inceleme e SET rol_ref = pg_temp.r01_ref(e.rol_ref, false, 'bilgi işlem') WHERE e.durum IN ('Açık', 'Onayda') AND e.rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE kilit_rol_talebi t SET rol_ref = pg_temp.r01_ref(t.rol_ref, true) WHERE t.durum IN ('Onayda', 'İade Edildi') AND t.rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE rol_tanimi_talebi t SET rol_ref = pg_temp.r01_ref(t.rol_ref), sahip_rol_ref = pg_temp.r01_ref(t.sahip_rol_ref) WHERE t.durum = 'Onay Bekliyor' AND (t.rol_ref IN (SELECT eski_ref FROM r01_kimlik) OR t.sahip_rol_ref IN (SELECT eski_ref FROM r01_kimlik));
UPDATE yetki_matrisi_talebi t SET rol_ref = pg_temp.r01_ref(t.rol_ref, false, t.izin) WHERE t.durum = 'Onay Bekliyor' AND t.rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE ucret_teklifi t SET rol_ref = pg_temp.r01_ref(t.rol_ref) WHERE t.durum IN ('Geçerli', 'CEO Onayında') AND t.rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE etik_bildirim t SET makam_rol_ref = pg_temp.r01_ref(t.makam_rol_ref, true) WHERE t.durum = 'Açık' AND t.makam_rol_ref IN (SELECT eski_ref FROM r01_kimlik);
UPDATE personel_karne_itiraz t SET makam_rol_ref = pg_temp.r01_ref(t.makam_rol_ref, true) WHERE t.durum = 'İncelemede' AND t.makam_rol_ref IN (SELECT eski_ref FROM r01_kimlik);

-- 10) Rol adını metinle tutan sütunlar.
-- Dosya ekibi: rol listesi yenilenir (geçmiş satırlar eski adla kalır, bu yüzden eski adlar da geçerlidir); etkin atamalar yeni ada geçer.
ALTER TABLE dosya_ekibi_atamasi DROP CONSTRAINT IF EXISTS dosya_ekibi_atamasi_rol_check;
UPDATE dosya_ekibi_atamasi SET rol = CASE rol WHEN 'Operasyon Yöneticisi' THEN 'Operasyon Müdürü' WHEN 'Teknik Yönetici' THEN 'Teknik Müdür' WHEN 'Saha Sorumlusu' THEN 'Saha Koordinatörü'
    WHEN 'Kalite Kontrolör' THEN 'Kalite Uzmanı' WHEN 'Yedek Kalite Kontrolör' THEN 'Yedek Kalite Uzmanı' WHEN 'Tedarik Sorumlusu' THEN 'Tedarik Uzmanı' ELSE rol END
 WHERE bitis_zamani IS NULL AND rol IN ('Operasyon Yöneticisi', 'Teknik Yönetici', 'Saha Sorumlusu', 'Kalite Kontrolör', 'Yedek Kalite Kontrolör', 'Tedarik Sorumlusu');
ALTER TABLE dosya_ekibi_atamasi ADD CONSTRAINT dosya_ekibi_atamasi_rol_check CHECK (rol IN ('Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Müdürü', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Müdür',
  'Saha Koordinatörü', 'Kalite Uzmanı', 'Yedek Kalite Uzmanı', 'Tedarik Uzmanı',
  -- R01 öncesi geçmiş atamalar (bitis_zamani dolu) eski adla kalır:
  'Operasyon Yöneticisi', 'Teknik Yönetici', 'Saha Sorumlusu', 'Kalite Kontrolör', 'Yedek Kalite Kontrolör', 'Tedarik Sorumlusu'));
-- Gözetim notu ve yat değeri görüşü: Operasyon Müdürü ve Teknik Müdür yazar; geçmiş notlar eski adla kalır.
ALTER TABLE gozetim_notu DROP CONSTRAINT IF EXISTS gozetim_notu_rol_check;
ALTER TABLE gozetim_notu ADD CONSTRAINT gozetim_notu_rol_check CHECK (rol IN ('Operasyon Müdürü', 'Teknik Müdür', 'Operasyon Yöneticisi', 'Teknik Yönetici'));
ALTER TABLE dosya_yat_degeri_gorusu DROP CONSTRAINT IF EXISTS dosya_yat_degeri_gorusu_rol_check;
UPDATE dosya_yat_degeri_gorusu SET rol = CASE rol WHEN 'Operasyon Yöneticisi' THEN 'Operasyon Müdürü' ELSE 'Teknik Müdür' END WHERE rol IN ('Operasyon Yöneticisi', 'Teknik Yönetici');
ALTER TABLE dosya_yat_degeri_gorusu ADD CONSTRAINT dosya_yat_degeri_gorusu_rol_check CHECK (rol IN ('Operasyon Müdürü', 'Teknik Müdür'));
ALTER TABLE teslim_kaydi DROP CONSTRAINT IF EXISTS teslim_kaydi_teslim_eden_rolu_check;
ALTER TABLE teslim_kaydi ADD CONSTRAINT teslim_kaydi_teslim_eden_rolu_check CHECK (teslim_eden_rolu IN ('Teknik Uzman', 'Saha Koordinatörü', 'Çözüm Ortağı Ekip Lideri', 'Saha Sorumlusu'));
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT IF EXISTS nobet_vardiyasi_katman_check;
UPDATE nobet_vardiyasi SET katman = CASE katman WHEN 'Operasyon Yöneticisi' THEN 'Operasyon Müdürü' ELSE 'Teknik Müdür' END WHERE bitis > now() AND katman IN ('Operasyon Yöneticisi', 'Teknik Yönetici');
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_katman_check CHECK (katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Operasyon Müdürü', 'Teknik Müdür', 'BT', 'Operasyon Yöneticisi', 'Teknik Yönetici'));

-- Tanım tablolarında tekil rol adı (sahip, yetkili, sorumlu).
UPDATE bt_varligi SET sahip_rol = pg_temp.r01_ad(sahip_rol, false, 'bilgi işlem') WHERE sahip_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE veri_kumesi SET sahip_rol = pg_temp.r01_ad(sahip_rol, true, kod || ' ' || ad), duzeltme_sorumlusu = pg_temp.r01_ad(duzeltme_sorumlusu, false, kod || ' ' || ad)
 WHERE sahip_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim) OR duzeltme_sorumlusu IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE rapor_tanimi SET sahip_rol = pg_temp.r01_ad(sahip_rol, false, ad) WHERE sahip_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE kalite_kurali SET sahip_rol = pg_temp.r01_ad(sahip_rol) WHERE sahip_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE sablon_metni SET sahip_rol = pg_temp.r01_ad(sahip_rol, false, kod) WHERE sahip_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE durum_sozlugu SET yetkili_rol = pg_temp.r01_ad(yetkili_rol, true, kayit_turu) WHERE yetkili_rol IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim);
UPDATE entegrasyon_tanimi SET hata_sorumlusu = pg_temp.r01_ad(hata_sorumlusu, false, 'bilgi işlem'), teknik_sahip = pg_temp.r01_ad(teknik_sahip, false, 'bilgi işlem')
 WHERE hata_sorumlusu IN (SELECT eski FROM r01_esleme) OR teknik_sahip IN (SELECT eski FROM r01_esleme);
UPDATE test_senaryosu SET rol = pg_temp.r01_ad(rol, false, kod) WHERE rol IN (SELECT eski FROM r01_esleme);
UPDATE toplanti_katalogu SET baskan_rol = pg_temp.r01_ad(baskan_rol, true, ad), duzenleyen_rol = pg_temp.r01_ad(duzenleyen_rol, false, ad), oto_roller = pg_temp.r01_dizi(oto_roller, false, ad),
       katilimcilar = pg_temp.r01_metin(katilimcilar);
UPDATE saklama_plani SET sorumlu_unvan = pg_temp.r01_metin(sorumlu_unvan) WHERE sorumlu_unvan IS DISTINCT FROM pg_temp.r01_metin(sorumlu_unvan);
-- Form ve kayıt kataloğu (YG-1513): dolduran/gören rol adları eşlenir; onaylayan sütununda kaldırılan müdürün onayı Direktöre geçer (ONAY YETKİSİ İSTİSNASI).
CREATE OR REPLACE FUNCTION pg_temp.r01_metin_onay(t text) RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE r record; s text := t;
BEGIN
  IF s IS NULL THEN RETURN NULL; END IF;
  FOR r IN SELECT eski, yeni FROM (SELECT eski, CASE WHEN eski = 'Bilgi Teknolojileri ve Firma Yönetimi Direktörü' THEN pg_temp.r01_bt_metin(t) WHEN mudur THEN direktor ELSE yeni END yeni FROM r01_esleme UNION ALL SELECT eski, yeni FROM r01_birim) x ORDER BY length(eski) DESC LOOP
    s := regexp_replace(s, '(^|[^[:alpha:]])' || regexp_replace(r.eski, '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g') || '(?![[:alpha:]])', '\1' || r.yeni, 'g');
  END LOOP;
  RETURN s;
END $$;
UPDATE form_katalogu SET dolduran = pg_temp.r01_metin(dolduran), goren = pg_temp.r01_metin(goren), onaylayan = pg_temp.r01_metin_onay(onaylayan)
 WHERE dolduran IS DISTINCT FROM pg_temp.r01_metin(dolduran) OR goren IS DISTINCT FROM pg_temp.r01_metin(goren) OR onaylayan IS DISTINCT FROM pg_temp.r01_metin_onay(onaylayan);
UPDATE sozlesme_kaydi SET sozlesme_sahibi_rolu = pg_temp.r01_ad(sozlesme_sahibi_rolu) WHERE sozlesme_sahibi_rolu IN (SELECT eski FROM r01_esleme);
-- Açık kayıtlarda sorumlu ve karar makamı.
UPDATE is_emri SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol) WHERE statu NOT IN ('Tamamlandı', 'Kapalı', 'İptal', 'Yerine Geçti') AND sorumlu_rol IN (SELECT eski FROM r01_esleme);
UPDATE gelen_talep SET yonlenen_rol = pg_temp.r01_ad(yonlenen_rol) WHERE durum <> 'Kapatıldı' AND yonlenen_rol IN (SELECT eski FROM r01_esleme);
UPDATE alacak_takip_adimi SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol) WHERE sorumlu_rol IN (SELECT eski FROM r01_esleme);
UPDATE nobet_cagrisi SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol) WHERE sorumlu_rol IN (SELECT eski FROM r01_esleme);
UPDATE proses_seansi SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol) WHERE durum IN ('Girildi', 'Karar Bekliyor') AND sorumlu_rol IN (SELECT eski FROM r01_esleme);
UPDATE master_plan_karti SET kabul_makami = pg_temp.r01_ad(kabul_makami, true) WHERE durum <> 'Tamamlandı' AND kabul_makami IN (SELECT eski FROM r01_esleme);
UPDATE garanti_sikayet SET itiraz_makami = pg_temp.r01_ad(itiraz_makami, true) WHERE statu <> 'Kapalı' AND itiraz_makami IN (SELECT eski FROM r01_esleme);
UPDATE saha_sorumlusu_talebi SET karar_makami = pg_temp.r01_ad(karar_makami, true) WHERE durum IN ('Bekliyor', 'Direktörde') AND karar_makami IN (SELECT eski FROM r01_esleme);
UPDATE degisiklik_bileti SET veri_sahibi_rol = pg_temp.r01_ad(veri_sahibi_rol, true) WHERE durum = 'Onayda' AND veri_sahibi_rol IN (SELECT eski FROM r01_esleme);
UPDATE alt_ortam_kopyasi SET veri_sahibi_rol = pg_temp.r01_ad(veri_sahibi_rol, true) WHERE veri_sahibi_rol IN (SELECT eski FROM r01_esleme);
UPDATE uygunsuzluk SET direktor_sorumlu_birim = pg_temp.r01_ad(direktor_sorumlu_birim) WHERE statu <> 'Kapalı' AND direktor_sorumlu_birim IN (SELECT eski FROM r01_birim);
UPDATE karne_agirlik_onerisi SET rol_adi = pg_temp.r01_ad(rol_adi) WHERE durum = 'Onayda' AND rol_adi IN (SELECT eski FROM r01_esleme);
UPDATE uyum_kurali SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol, false, alan || ' ' || yukumluluk), dogrulayan_rol = pg_temp.r01_ad(dogrulayan_rol, true, alan || ' ' || yukumluluk)
 WHERE sorumlu_rol IN (SELECT eski FROM r01_esleme) OR dogrulayan_rol IN (SELECT eski FROM r01_esleme);
UPDATE uyum_gorevi SET sorumlu_rol = pg_temp.r01_ad(sorumlu_rol, false, ad), dogrulayan_rol = pg_temp.r01_ad(dogrulayan_rol, true, ad)
 WHERE durum <> 'Kapalı' AND (sorumlu_rol IN (SELECT eski FROM r01_esleme) OR dogrulayan_rol IN (SELECT eski FROM r01_esleme));

-- Rol adı dizileri.
UPDATE akademi_ders SET roller = pg_temp.r01_dizi(roller) WHERE roller && (SELECT array_agg(eski) FROM r01_esleme);
UPDATE duyuru SET hedef_roller = pg_temp.r01_dizi(hedef_roller), hedef_birimler = pg_temp.r01_dizi(hedef_birimler)
 WHERE durum IN ('Onay Bekliyor', 'Yayında') AND (hedef_roller && (SELECT array_agg(eski) FROM r01_esleme) OR hedef_birimler && (SELECT array_agg(eski) FROM r01_birim));
UPDATE egitim_plani SET hedef_roller = pg_temp.r01_dizi(hedef_roller) WHERE hedef_roller && (SELECT array_agg(eski) FROM r01_esleme);
UPDATE harita_katmani SET gorebilen_roller = pg_temp.r01_dizi(gorebilen_roller) WHERE gorebilen_roller && (SELECT array_agg(eski) FROM r01_esleme);
UPDATE alan_erisim_kurali SET yalniz_roller = pg_temp.r01_dizi(yalniz_roller) WHERE yalniz_roller && (SELECT array_agg(eski) FROM r01_esleme);

-- E-posta kutuları (R01): info@ Müşteri ve Paydaş Gelişim Uzmanı + Paydaş Yönetimi Uzmanı; ticari@ Muhasebe ve Finans Uzmanı (Ticari İşler Direktörü görür);
-- portal@ Bilgi İşlem Uzmanı; operasyon@ Operasyon Müdürü + Dosya Sorumlusu; teknik@ Teknik Müdür, Teknik Uzman, Saha Koordinatörü; tedarik@ Tedarik Uzmanı (Teknik ve Operasyon Direktörü görür).
UPDATE eposta_kutusu SET birimler = '{}', ek_roller = ARRAY['Müşteri ve Paydaş Gelişim Uzmanı', 'Paydaş Yönetimi Uzmanı'], salt_okunur_roller = ARRAY['Strateji ve Paydaş İlişkileri Direktörü'], yonetici_rolleri = ARRAY['Strateji ve Paydaş İlişkileri Direktörü'] WHERE kod = 'info';
UPDATE eposta_kutusu SET birimler = ARRAY['Operasyon Müdürlüğü'], ek_roller = '{}', salt_okunur_roller = ARRAY['Teknik ve Operasyon Direktörü'], yonetici_rolleri = ARRAY['Operasyon Müdürü'] WHERE kod = 'operasyon';
UPDATE eposta_kutusu SET birimler = '{}', ek_roller = ARRAY['Muhasebe ve Finans Uzmanı'], salt_okunur_roller = ARRAY['Ticari İşler Direktörü'], yonetici_rolleri = ARRAY['Ticari İşler Direktörü'] WHERE kod = 'ticari';
UPDATE eposta_kutusu SET birimler = ARRAY['Teknik Müdürlük'], ek_roller = '{}', salt_okunur_roller = ARRAY['Teknik ve Operasyon Direktörü'], yonetici_rolleri = ARRAY['Teknik Müdür'] WHERE kod = 'teknik';
UPDATE eposta_kutusu SET birimler = '{}', ek_roller = ARRAY['Tedarik Uzmanı'], salt_okunur_roller = ARRAY['Teknik ve Operasyon Direktörü'], yonetici_rolleri = ARRAY['Teknik ve Operasyon Direktörü'] WHERE kod = 'tedarik';
UPDATE eposta_kutusu SET birimler = '{}', ek_roller = ARRAY['Bilgi İşlem Uzmanı'], salt_okunur_roller = ARRAY['Ticari İşler Direktörü'], yonetici_rolleri = ARRAY['Ticari İşler Direktörü'] WHERE kod = 'portal';

-- 11) İkiz görev planı (İKZ-2, CEO 19.12.2026): eski satırlar pasif, 16 satır rol adıyla.
ALTER TABLE ikiz_gorev_plani ADD COLUMN IF NOT EXISTS aktif boolean NOT NULL DEFAULT true; -- DNT-205: elle yeniden uygulamada sütun zaten varsa kırılmaz
UPDATE ikiz_gorev_plani SET aktif = false;
INSERT INTO ikiz_gorev_plani (asil_rol_adi, rol_adi, atama_turu, bagli_rol_adlari, aciklama, sira, aktif) VALUES
  ('Genel Müdür Yardımcısı', 'Operasyon Müdürü', 'Geçici Vekil', '{}', NULL, 10, true), -- R01: GMY tek vekil sahibi; R00'daki CEO ikinci sahip satırının Dosya Sorumlusu bağı taşınmaz (asıl Dosya Sorumlusu gelince Operasyon Müdürü sahipsiz kalmasın)
  ('Genel Müdür Yardımcısı', 'Dosya Sorumlusu', 'İkiz Görev', '{}', NULL, 20, true),
  ('Genel Müdür Yardımcısı', 'Muhasebe ve Finans Uzmanı', 'İkiz Görev', '{}', NULL, 30, true),
  ('Ticari İşler Direktörü', 'Bilgi İşlem Uzmanı', 'İkiz Görev', '{}', NULL, 10, true),
  ('Ticari İşler Direktörü', 'İnsan Kaynakları Uzmanı', 'İkiz Görev', '{}', NULL, 20, true),
  ('Ticari İşler Direktörü', 'İdari İşler Uzmanı', 'İkiz Görev', '{}', NULL, 30, true),
  ('Ticari İşler Direktörü', 'Tedarik Uzmanı', 'İkiz Görev', '{}', NULL, 40, true),
  ('Hukuk, Risk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı', 'İkiz Görev', '{}', NULL, 10, true),
  ('Hukuk, Risk ve Uyum Direktörü', 'Kalite Uzmanı', 'İkiz Görev', '{}', NULL, 20, true),
  ('Hukuk, Risk ve Uyum Direktörü', 'CEO Asistanı', 'İkiz Görev', '{}', NULL, 30, true),
  ('Hukuk, Risk ve Uyum Direktörü', 'Muhasebe ve Finans Uzmanı', 'İkiz Görev', '{}', 'İkinci sahip; ödeme kaydı (görev ayrılığı, ROL-4)', 40, true),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Müşteri ve Paydaş Gelişim Uzmanı', 'İkiz Görev', '{}', NULL, 10, true),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Risk Uzmanı', 'İkiz Görev', '{}', NULL, 20, true),
  ('Teknik ve Operasyon Direktörü', 'Teknik Müdür', 'Geçici Vekil', '{}', NULL, 10, true),
  ('Teknik ve Operasyon Direktörü', 'Teknik Uzman', 'İkiz Görev', '{}', NULL, 20, true),
  ('Teknik ve Operasyon Direktörü', 'Saha Koordinatörü', 'İkiz Görev', '{}', NULL, 30, true),
  ('Teknik ve Operasyon Direktörü', 'Paydaş Yönetimi Uzmanı', 'İkiz Görev', '{}', NULL, 40, true)
ON CONFLICT (asil_rol_adi, rol_adi) DO UPDATE SET atama_turu = EXCLUDED.atama_turu, bagli_rol_adlari = EXCLUDED.bagli_rol_adlari, aciklama = EXCLUDED.aciklama, sira = EXCLUDED.sira, aktif = true;

-- 12) Değer listeleri: kod içinde kullanılan listeler eşlenir (kurulum veri/deger_listeleri.tsv'den açıklamaları günceller).
UPDATE deger_listesi SET deger = 'Teknik ve Operasyon Direktörü → Teknik Müdür / Operasyon Müdürü' WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Teknik ve Operasyon Direktörü → Operasyon Müdürü (operasyon) / Teknik Müdür (teknik)'
  AND NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Teknik ve Operasyon Direktörü → Teknik Müdür / Operasyon Müdürü');
UPDATE deger_listesi SET deger = 'Ticari İşler Direktörü → Muhasebe ve Finans Uzmanı', aciklama = 'Yalnız hazırlık yetkisi; onaylar GMY''ye gider' WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Ticari İşler Direktörü → Muhasebe ve Finans Müdürü'
  AND NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Ticari İşler Direktörü → Muhasebe ve Finans Uzmanı');
UPDATE deger_listesi SET deger = 'Hukuk, Risk ve Uyum Direktörü → Hukuk ve Uyum Uzmanı' WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Hukuk ve Uyum Direktörü → Hukuk ve Uyum Uzmanı'
  AND NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Hukuk, Risk ve Uyum Direktörü → Hukuk ve Uyum Uzmanı');
UPDATE deger_listesi SET deger = 'Strateji ve Paydaş İlişkileri Direktörü → Müşteri ve Paydaş Gelişim Uzmanı', aciklama = 'Yalnız hazırlık yetkisi; onaylar GMY''ye gider' WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Strateji ve Kurumsal Gelişim Direktörü → Müşteri ve Paydaş İlişkileri Müdürü'
  AND NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Strateji ve Paydaş İlişkileri Direktörü → Müşteri ve Paydaş Gelişim Uzmanı');
UPDATE deger_listesi SET deger = 'Müdür → bağlı olduğu Direktör' WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Müdür → kendi Müdür Yardımcısı, yoksa bağlı olduğu Direktör'
  AND NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_KRITIK_POZISYON_VEKILI' AND deger = 'Müdür → bağlı olduğu Direktör');

-- Değeri tam rol veya birim adı olan satırlar yeni ada geçer; aynı listede yeni ad zaten varsa eski satır silinmez, kapalı rol olarak işaretlenir.
DO $$
DECLARE d record; y text;
BEGIN
  FOR d IN SELECT liste_kodu, deger, aciklama FROM deger_listesi WHERE deger IN (SELECT eski FROM r01_esleme UNION SELECT eski FROM r01_birim) ORDER BY liste_kodu, sira LOOP
    y := pg_temp.r01_ad(d.deger, false, d.liste_kodu || ' ' || coalesce(d.aciklama, ''));
    IF NOT EXISTS (SELECT 1 FROM deger_listesi WHERE liste_kodu = d.liste_kodu AND deger = y) THEN
      UPDATE deger_listesi SET deger = y WHERE liste_kodu = d.liste_kodu AND deger = d.deger;
    ELSE
      UPDATE deger_listesi SET aciklama = left('Kapalı rol (R01, CEO 19.12.2026): ' || y || coalesce('. ' || d.aciklama, ''), 1000) WHERE liste_kodu = d.liste_kodu AND deger = d.deger;
    END IF;
  END LOOP;
END $$;

-- 13) Karne göstergeleri (R01 rol kartlarından; her rolde ağırlık toplamı %100). Kartta yer almayan eski gösterge silinmez, ağırlığı 0 olur.
CREATE TEMP TABLE r01_karne (rol_adi text, gosterge text, hesap text, veri_kaynagi text, hedef text, agirlik numeric, sira integer) ON COMMIT DROP;
INSERT INTO r01_karne VALUES
  ('CEO', 'Onay süresi uyumu', 'CEO''ya arz edilip kademe bekleme süresi içinde sonuçlandırılan onay sayısı / CEO''ya arz edilen onay sayısı × 100 (Kritik 30 dk, Yüksek 2 s, Normal 4 s, Planlı 8 saat)', 'Onay modülü – onay silsilesi zaman damgaları', '≥ %95', 20.0, 5011),
  ('CEO', 'Yönetim kararı kapanış oranı', 'TPL-03/04/05 kararlarından vadesinde kapatılan eylem sayısı / vadesi gelen eylem sayısı × 100', 'Toplantılar modülü – karar ve eylem kayıtları', '≥ %90', 20.0, 5012),
  ('CEO', 'Şirket teklif dönüşüm oranı', 'Dönemde onaylanan teklif sayısı / sunulan teklif sayısı × 100 (üç aylık ortalama ayrıca hesaplanır)', 'Fiyat Teklifi modülü – teklif statüleri', '≥ %70; üç aylık ortalama %60 altı uyarı (Cilt VI §9.2)', 15.0, 5013),
  ('CEO', 'Sigorta tahsilat süresi uyumu', 'Fatura tarihinden itibaren 30 gün içinde tahsil edilen sigorta faturası tutarı / vadesi gelen sigorta faturası tutarı × 100', 'Fatura ve Tahsilat modülü – FR-TIC-010', '≥ %95', 15.0, 5014),
  ('CEO', 'Kritik dosya ilk yanıt uyumu', '30 dakika içinde yetkili ilk yanıt verilen Kritik dosya sayısı / Kritik dosya sayısı × 100', 'İhbar ve Dosya modülü – FR-OPS-009 zaman damgaları', '≥ %95', 15.0, 5015),
  ('CEO', 'İlk seferde kabul oranı (şirket)', 'İlk kontrolde düzeltmesiz kabul edilen iş paketi sayısı / kabul edilen iş paketi sayısı × 100', 'Kalite, Test ve Kabul modülü – FR-KLT-009', '≥ %90 (başlangıç hedefi, ilk 180 gün verisiyle güncellenir)', 15.0, 5016),
  ('CEO Asistanı', 'Toplantı düzenleme uyumu', 'Davetleri ve gündem paketi toplantıdan en az 24 saat önce sistemde tamamlanan TPL-03/04/05/10 sayısı / yapılan toplantı sayısı × 100', 'Toplantılar modülü – davet ve paket zaman damgaları', '≥ %95', 30.0, 5021),
  ('CEO Asistanı', 'Tutanak kayıt süresi', 'Kararları toplantıdan sonra 24 saat içinde kayda işlenen toplantı sayısı / yapılan toplantı sayısı × 100', 'Toplantılar modülü – karar kayıt zamanı', '≥ %95', 30.0, 5022),
  ('CEO Asistanı', 'Yönetim eylemi takip oranı', 'Vadesi geçen yönetim eylemlerinden vade + 24 saat içinde sahibine ve CEO''ya hatırlatma kaydı açılanlar / vadesi geçen yönetim eylemleri × 100', 'Toplantılar modülü – eylem ve bildirim kayıtları', '%100', 25.0, 5023),
  ('CEO Asistanı', 'Yazışma aktarım süresi', 'CEO''ya gelen ve 24 saat içinde YATONET 360 kaydına aktarılan yazışma sayısı / gelen yazışma sayısı × 100', 'Bildirim ve doküman kayıtları – zaman damgası', '≥ %98', 15.0, 5024),
  ('Genel Müdür Yardımcısı', 'Onay süresi uyumu', 'GMY''ye arz edilip kademe bekleme süresi içinde sonuçlandırılan onay / GMY''ye arz edilen onay × 100', 'Onay modülü', '≥ %95', 25.0, 5031),
  ('Genel Müdür Yardımcısı', 'Direktörlük karne ortalaması', 'Bağlı dört direktörün aylık karne puanlarının aritmetik ortalaması', 'Akademi ve Karne modülü', '≥ 80 / 100', 20.0, 5032),
  ('Genel Müdür Yardımcısı', 'Bütçe sapması uyumu', 'Kapanan dosyalardan bitiş maliyeti güncel bütçeye göre ±%5 içinde kalanlar / kapanan dosyalar × 100', 'İş emri ve bütçe kayıtları, ön muhasebe modülü', '≥ %90 (bütçe sapması hedefi ±%5, Cilt VI §9.2)', 20.0, 5033),
  ('Genel Müdür Yardımcısı', 'Eskalasyon kapanış süresi', 'GMY''ye taşınan eskalasyonlardan 48 saat içinde karara bağlananlar / GMY''ye taşınan eskalasyonlar × 100', 'Eskalasyon ve görev kayıtları', '≥ %90', 20.0, 5034),
  ('Genel Müdür Yardımcısı', 'Vadesi 30 günü geçen alacak oranı', 'Vadesi 30 günü geçen alacak tutarı / toplam açık alacak tutarı × 100 (EUR)', 'Fatura ve Tahsilat modülü – yaşlandırma', '≤ %5', 15.0, 5035),
  ('Ticari İşler Direktörü', 'Teklif dönüşüm oranı', 'Onaylanan teklif / sunulan teklif × 100 (teknik ret nedenli kayıplar paydadan ayrı raporlanır)', 'Fiyat Teklifi modülü', '≥ %70 (Cilt VI §9.2)', 20.0, 5041),
  ('Ticari İşler Direktörü', 'Mali kapanış süresi', 'Teknik bitişten mali kapanışa 10 iş günü içinde geçen dosya / mali kapanışı yapılan dosya × 100', 'İhbar ve Dosya modülü – Teknik Kapalı ve Kapalı zaman damgaları', '≥ %90 (≤10 iş günü; 15 iş günü uyarı)', 15.0, 5042),
  ('Ticari İşler Direktörü', 'Sigorta tahsilat süresi uyumu', '30 gün içinde tahsil edilen sigorta faturası tutarı / vadesi gelen sigorta faturası tutarı × 100', 'Fatura ve Tahsilat modülü', '≥ %95', 20.0, 5043),
  ('Ticari İşler Direktörü', 'Onay süresi uyumu', 'TİD''e arz edilip bekleme süresi içinde sonuçlanan onay / TİD''e arz edilen onay × 100', 'Onay modülü', '≥ %95', 15.0, 5044),
  ('Ticari İşler Direktörü', 'Sistem erişilebilirliği', 'Dönemde planlı bakım dışı kesintisiz geçen süre / toplam süre × 100', 'Platform olay ve izleme kayıtları', '≥ %99,5; Kritik süreçte kesinti ≤24 saat, veri kaybı ≤4 saat', 15.0, 5045),
  ('Ticari İşler Direktörü', 'Sürüm kabul zamanlılığı', 'Planlanan tarihte kabul edilen sürüm / planlanan sürüm × 100', 'Sürüm ve yayın kayıtları', '≥ %90', 15.0, 5046),
  ('Muhasebe ve Finans Uzmanı', 'Teklif hazırlama süresi uyumu', 'Öncelik sınıfı süresi içinde (firma girdisinden sonra Kritik 1, Yüksek 2, Normal 5, Planlı 7 iş günü; K-217) sunulan teklif / hazırlanan teklif × 100', 'Fiyat Teklifi modülü – keşif kapanışı ve gönderim zamanı', '≥ %95', 20.0, 5051),
  ('Muhasebe ve Finans Uzmanı', 'Proforma süre uyumu', 'Teknik kabulden itibaren 48 saat içinde hazırlanan proforma / teknik kabulü yapılan dosya × 100', 'Fatura ve Tahsilat modülü', '≥ %95', 15.0, 5052),
  ('Muhasebe ve Finans Uzmanı', 'Tahsilat basamağı uyumu', 'Vadesi geçen alacaklardan takip basamağı gününde işlenen / vadesi geçen alacak × 100', 'FR-TIC-010 takip basamağı', '≥ %95', 15.0, 5053),
  ('Muhasebe ve Finans Uzmanı', 'Firma ödeme takvimi uyumu', '45/120 gün (Çözüm Ortağı) ve 60 gün (tedarikçi) kuralına göre vadesinde ödenen tutar / vadesi gelen tutar × 100', 'Ön muhasebe ödeme takvimi, ödeme ve dekont kayıtları', '≥ %98', 20.0, 5054),
  ('Muhasebe ve Finans Uzmanı', 'Aylık mutabakat tamamlama', 'İzleyen ayın 5. iş günü saat 12:00''ye kadar farkları sınıflandırılmış banka, kasa ve cari mutabakat sayısı / mutabakat yapılması gereken hesap sayısı × 100', 'Ön muhasebe modülü – mutabakat kayıtları', '≥ %95', 15.0, 5055),
  ('Muhasebe ve Finans Uzmanı', 'Mükerrer ödeme sayısı', 'Dönemde tespit edilen mükerrer veya hatalı hesaba yapılan ödeme adedi', 'Ödeme ve dekont kayıtları, mükerrerlik uyarı kaydı', '0', 15.0, 5056),
  ('İnsan Kaynakları Uzmanı', 'Zorunlu eğitim tamamlama oranı', 'Zorunlu eğitimleri geçerli personel / toplam LGM personeli × 100', 'Akademi ve Karne modülü', '≥ %98', 20.0, 5061),
  ('İnsan Kaynakları Uzmanı', 'İzin kontrol zamanlılığı', 'İzin başlamadan bakiye kontrolü tamamlanan talep / izin talebi × 100', 'İzin modülü', '%100', 20.0, 5062),
  ('İnsan Kaynakları Uzmanı', 'Karne dönem kapanış zamanlılığı', 'Dönem sonunu izleyen 5. iş günü saat 12:00''ye kadar kapanan karne / toplam karne × 100', 'Akademi ve Karne modülü', '%100', 15.0, 5063),
  ('İnsan Kaynakları Uzmanı', 'Oryantasyon ve simülasyon uyumu', 'İlk gerçek dosyasından önce oryantasyonu ve en az 3 simülasyonu tamamlayan yeni personel / yeni personel × 100', 'Akademi kayıtları ve dosya atama kayıtları', '%100', 15.0, 5064),
  ('İnsan Kaynakları Uzmanı', 'Ayrılışta erişim kapatma süresi', 'Son iş günü sonuna kadar erişim kapatma talebi açılan ayrılış / ayrılış × 100', 'Personel kayıtları ve erişim talep kayıtları', '%100', 15.0, 5065),
  ('İnsan Kaynakları Uzmanı', 'Puantaj aktarım zamanlılığı', 'Bordro için izleyen ayın 3. iş günü saat 12:00''ye kadar muhasebe hizmetine iletilen puantaj (1/0)', 'Personel modülü – puantaj aktarım kaydı', '%100', 15.0, 5066),
  ('İdari İşler Uzmanı', 'İdari talep karşılama süresi', 'Talepten itibaren 120 saat içinde karşılanan idari talep / idari talep × 100', 'İdari talep ve sipariş kayıtları', '≥ %90 (başlangıç hedefi)', 25.0, 5071),
  ('İdari İşler Uzmanı', 'Talep kayıt süresi', '8 saat içinde kayda alınan idari talep / gelen idari talep × 100', 'İdari talep kayıtları', '≥ %95', 10.0, 5072),
  ('İdari İşler Uzmanı', 'Sipariş teslim takibi', 'Teslim tarihi geçmeden durumu güncellenen açık sipariş / açık sipariş × 100', 'İdari sipariş kayıtları', '≥ %95', 15.0, 5073),
  ('İdari İşler Uzmanı', 'Zimmet kayıt tamlığı', 'Sayımda kayıtla eşleşen varlık / sayılan varlık × 100', 'Varlık envanteri ve sayım kaydı', '≥ %98', 20.0, 5074),
  ('İdari İşler Uzmanı', 'İdari bütçe uyumu', 'Gerçekleşen idari gider / bütçelenen idari gider × 100', 'Ön muhasebe – bütçe-gerçekleşme', '≤ %100', 15.0, 5075),
  ('İdari İşler Uzmanı', 'Sözleşme yenileme hazırlığı', 'Fesih bildirim son gününden en az 45 gün önce kararı kaydedilen idari sözleşme / süresi yaklaşan idari sözleşme × 100', 'Sözleşme kayıtları – hatırlatma görevleri', '%100', 15.0, 5076),
  ('Bilgi İşlem Uzmanı', 'Yedek başarı oranı', 'Başarıyla tamamlanan planlı yedek işi / planlı yedek işi × 100', 'Yedek izleme kayıtları', '≥ %99', 15.0, 5081),
  ('Bilgi İşlem Uzmanı', 'Geri yükleme testi zamanlılığı', 'Takvimde (aylık örnek, 6 aylık tam, yıllık tatbikat) tamamlanan test / planlanan test × 100', 'FR-KLT-013 ve test kayıtları', '%100', 15.0, 5082),
  ('Bilgi İşlem Uzmanı', 'Erişim incelemesi zamanlılığı', 'Takviminde tamamlanan erişim incelemesi / planlanan × 100', 'Erişim inceleme kayıtları', '%100', 15.0, 5083),
  ('Bilgi İşlem Uzmanı', 'Destek hizmet seviyesi uyumu', 'D1–D4 hedef yanıt ve çözüm süresi içinde kapanan talep / kapanan talep × 100', 'Destek Talebi kayıtları', '≥ %95', 20.0, 5084),
  ('Bilgi İşlem Uzmanı', 'Onaysız değişiklik sayısı', 'Değişiklik bileti veya onayı bulunmayan üretim değişikliği adedi', 'Değişiklik ve oturum kayıtları', '0', 20.0, 5085),
  ('Bilgi İşlem Uzmanı', 'Ayrılışta erişim kapatma', 'Son iş günü sonunda kapatılan hesap / ayrılan personel × 100', 'Erişim ve personel kayıtları', '%100', 15.0, 5086),
  ('Hukuk, Risk ve Uyum Direktörü', 'KVKK başvuru yanıt süresi', 'Yasal süre (30 gün) içinde karara bağlanan başvuru / sonuçlanan başvuru × 100', 'KVKK Başvurusu kayıtları', '%100', 20.0, 5091),
  ('Hukuk, Risk ve Uyum Direktörü', 'Veri ihlali bildirim süresi', 'Kurula bildirim gerekli ihlallerden öğrenmeden itibaren 72 saat içinde bildirilen / bildirim gerekli ihlal × 100', 'FR-HUK-002 kayıtları', '%100 (olay yoksa gri)', 15.0, 5092),
  ('Hukuk, Risk ve Uyum Direktörü', 'Hukuki görüş süresi', 'Talepten itibaren 72 saat içinde verilen hukuki görüş / talep edilen görüş × 100', 'Görev kayıtları – hukuki görüş talepleri', '≥ %90 (başlangıç hedefi)', 15.0, 5093),
  ('Hukuk, Risk ve Uyum Direktörü', 'Periyodik gözden geçirme zamanlılığı', 'Tarihinde tamamlanan mevzuat matrisi, imha ve Resmî Gazete taraması / planlanan × 100', 'FR-KLT-013 periyodik takvim', '%100', 15.0, 5094),
  ('Hukuk, Risk ve Uyum Direktörü', 'Düzeltici faaliyet etkinliği', 'Süresinde kapanıp 90 gün içinde aynı kök nedenle tekrarlamayan faaliyet / kapanan faaliyet × 100', 'FR-UYG-005 kayıtları', '≥ %85', 20.0, 5095),
  ('Hukuk, Risk ve Uyum Direktörü', 'İlk seferde kabul oranı', 'İlk kontrolde düzeltmesiz kabul edilen iş / kabul edilen iş × 100', 'Kalite, Test ve Kabul modülü', '≥ %90 (başlangıç hedefi)', 15.0, 5096),
  ('Hukuk ve Uyum Uzmanı', 'KVKK başvuru hazırlık süresi', 'Başvurudan itibaren 20 gün içinde karar taslağı Direktöre sunulan başvuru / başvuru × 100', 'KVKK Başvurusu kayıtları', '≥ %95', 30.0, 5101),
  ('Hukuk ve Uyum Uzmanı', 'Resmî Gazete tarama sürekliliği', 'Haftalık tarama kaydı bulunan hafta / dönemdeki hafta × 100', 'FR-KLT-013 periyodik görev kayıtları', '%100', 20.0, 5102),
  ('Hukuk ve Uyum Uzmanı', 'Sözleşme kaydı tamlığı', 'Zorunlu alanları (fesih bildirim günü, Sözleşme Sahibi, sürüm) eksiksiz sözleşme kaydı / sözleşme kaydı × 100', 'Sözleşme kayıtları', '%100', 25.0, 5103),
  ('Hukuk ve Uyum Uzmanı', 'İmha listesi zamanlılığı', 'Ocak ve Temmuz dönemi başlamadan hazırlanan imha listesi / dönem sayısı × 100', 'İmha listesi kayıtları', '%100', 25.0, 5104),
  ('Risk Uzmanı', 'Aylık dosya örneklemi gerçekleşmesi', 'Denetlenen kapanmış dosya / (kapanan dosya × %10) × 100', 'İç denetim kayıtları ve kapanış kayıtları', '≥ %100', 20.0, 5111),
  ('Risk Uzmanı', 'Yıllık plan gerçekleşmesi', 'Takviminde tamamlanan denetim (mali kontrol 3 aylık, firma saha yıllık, BG ve KVKK yıllık) / planlanan × 100', 'İç denetim programı', '≥ %95', 15.0, 5112),
  ('Risk Uzmanı', 'Bulgu kanıt tamlığı', 'Koşul, ölçüt, neden, etki ve kanıt alanları dolu bulgu / bulgu × 100', 'Denetim bulgu kayıtları', '%100', 15.0, 5113),
  ('Risk Uzmanı', 'Rapor zamanlılığı', 'Denetim bitiminden itibaren 120 saat içinde CEO''ya sunulan rapor / tamamlanan denetim × 100', 'İç denetim raporları', '≥ %95', 15.0, 5114),
  ('Risk Uzmanı', 'Çalışma izni uyumu', 'İzin gerektiren işlerden geçerli FR-ISG-001 İzin Belgesi Kaydıyla başlayan iş / izin gerektiren iş × 100', 'FR-ISG-001 ve iş emri kayıtları', '%100', 20.0, 5115),
  ('Risk Uzmanı', 'İş durdurma kapanış uyumu', 'Doğrulanmış tedbir ve yetkili yeniden başlatmayla kapanan iş durdurma / iş durdurma × 100', 'FR-UYG-001 ve Mobil Saha kayıtları', '%100', 15.0, 5116),
  ('Kalite Uzmanı', 'Kontrol zamanlılığı', 'Planlanan tarih ve saatte yapılan atanmış kontrol / atanmış kontrol × 100', 'FR-KLT-002 kayıtları', '≥ %95', 20.0, 5121),
  ('Kalite Uzmanı', 'Kontrol kaydı tamlığı', 'Fotoğraf, ölçüm ve cihaz kimliği bağlı kontrol kaydı / kontrol kaydı × 100', 'Kalite, Test ve Kabul modülü', '≥ %98', 15.0, 5122),
  ('Kalite Uzmanı', 'Uygunsuzluk süre uyumu', 'Süresinde düzeltilen Minör (120 saat) ve planı sunulan Majör (48 saat) uygunsuzluk / toplam Minör+Majör × 100', 'FR-KLT-008 kayıtları', '≥ %95', 20.0, 5123),
  ('Kalite Uzmanı', 'Kalite planı tamlığı', 'İş emri açılışında FR-KLT-014''ü bulunan dosya / iş emri açılan dosya × 100', 'Kalite, Test ve Kabul modülü', '%100', 15.0, 5124),
  ('Kalite Uzmanı', 'Kalibrasyon güncelliği', 'Kalibrasyonu ve ara doğrulaması geçerli cihaz / envanterdeki aktif cihaz × 100', 'Kalibrasyon envanteri', '%100', 15.0, 5125),
  ('Kalite Uzmanı', 'Garanti dönüşü (kontrol ettiği işler)', 'Kontrol edip kabul ettiği işlerden izleme döneminde geçerli garanti bildirimi alan iş / kabul ettiği iş × 100', 'FR-KLT-012 ve kabul kayıtları', '≤ %3 (başlangıç hedefi)', 15.0, 5126),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Aylık sigorta performans raporu zamanlılığı', 'RP-TIC-001 ile birlikte gönderilen performans raporu / panelde aktif sigorta şirketi × 100', 'Fatura ve Tahsilat ile Raporlar modülü – gönderim kaydı', '%100', 20.0, 5131),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Müşteri memnuniyet puanı', 'Dönemde kapanan dosyaların teslim sonrası geri bildirim puanlarının ortalaması (5 üzerinden)', 'Memnuniyet anketi (Teknik Kapalı statüsünden 48 saat sonra; genel, iletişim, iş kalitesi ortalaması) → FR-KLT-011 (ekran adımı: Dosya Kapanış; K-194) müşteri memnuniyet puanı alanı (K-205)', '≥ 4,3 / 5 (başlangıç hedefi)', 20.0, 5132),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Aktif sigorta şirketi sayısı artışı', 'Dönem sonu panelde aktif sigorta şirketi sayısı − dönem başı sayı', 'CRM paydaş kayıtları', 'Yıllık iş geliştirme planındaki hedef (CEO onayıyla)', 15.0, 5133),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Tekrarlayan şikâyet oranı', 'Tekrarlayan işaretli şikâyet / şikâyet × 100', 'FR-KLT-012 Tekrarlayan işareti', '≤ %10', 15.0, 5134),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Alternatif kapasite kapsamı', 'Doğrulanmış yedek kapasitesi bulunan kritik branş-bölge sayısı / kritik branş-bölge sayısı × 100', 'Firma Sicili ve Harita modülü', '≥ %80 (başlangıç hedefi)', 15.0, 5135),
  ('Strateji ve Paydaş İlişkileri Direktörü', 'Firma statü kararı süresi', 'Askı veya çıkarma önerisinden itibaren 120 saat içinde karara bağlanan / öneri sayısı × 100', 'Firma statü karar kayıtları', '≥ %90', 15.0, 5136),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'Şikâyet sonuç süresi uyumu', '10 iş günü içinde sonucu bildirilen şikâyet / sonuçlanan şikâyet × 100', 'FR-KLT-012 kayıtları', '≥ %95', 20.0, 5141),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'Şikâyet ilk yanıt uyumu', 'Öncelik sınıfı ilk yanıt süresinde yanıtlanan şikâyet / şikâyet × 100', 'FR-KLT-012', '≥ %95', 20.0, 5142),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'Ara bilgilendirme uyumu', 'Açık şikâyetlerden en az haftada bir ara bilgilendirme kaydı bulunan / açık şikâyet × 100', 'FR-KLT-012 ve iletişim kayıtları', '≥ %95', 15.0, 5143),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'Memnuniyet anketi gönderim doğruluğu', 'Anketi doğru kişiye (yetkili temsilci) giden ve hariç tutulan dosyalarda (uyuşmazlık, hükmi tam ziya, tam ziya, vefat) gönderilmeyen dosya / Teknik Kapalı dosya × 100', 'Bildirim kayıtları', '≥ %95', 15.0, 5144),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'CRM kayıt tamlığı', 'Zorunlu alanları eksiksiz paydaş kaydı / paydaş kaydı × 100', 'CRM kayıtları – veri kalitesi kontrolü', '≥ %98', 15.0, 5145),
  ('Müşteri ve Paydaş Gelişim Uzmanı', 'Sigorta performans raporu zamanlılığı', 'RP-TIC-001 ile birlikte gönderime hazırlanan performans raporu / aktif panel sigorta şirketi × 100', 'Raporlar modülü', '%100', 15.0, 5146),
  ('Paydaş Yönetimi Uzmanı', 'Belge güncelliği', 'Geçerli zorunlu belgesi bulunan aktif firma / aktif firma × 100', 'Firma Sicili – belge geçerlilik alanları', '%100 (süresi dolmuş belgeyle görevlendirme 0)', 20.0, 5151),
  ('Paydaş Yönetimi Uzmanı', 'Sicil veri kalitesi', 'Veri kalitesi kontrollerinden hatasız geçen sicil kaydı / sicil kaydı × 100', 'Sicil veri kalitesi kontrolleri', '≥ %98', 20.0, 5152),
  ('Paydaş Yönetimi Uzmanı', 'Periyodik sicil gözden geçirme zamanlılığı', 'Takviminde (yıllık, 3 aylık koşullu, 3 aylık karne) tamamlanan gözden geçirme / planlanan × 100', 'FR-KLT-013 takvimi', '%100', 15.0, 5153),
  ('Paydaş Yönetimi Uzmanı', 'Başvuru değerlendirme süresi', 'Tam dosyadan itibaren 15 iş günü içinde karara sunulan başvuru / tam dosya × 100', 'Firma Sicili – kayıt aşaması zaman damgaları', '≥ %85 (başlangıç hedefi)', 15.0, 5154),
  ('Paydaş Yönetimi Uzmanı', 'Denetim planı gerçekleşmesi', 'Planlanan tarihte yapılan firma denetimi / planlanan denetim × 100', 'Firma denetim planı kayıtları', '≥ %90', 15.0, 5155),
  ('Paydaş Yönetimi Uzmanı', 'Dönem kartı zamanlılığı', 'Dönem sonundan itibaren 10 iş günü içinde hazırlanan firma kartı / aktif firma × 100', 'Firma performans kartları', '≥ %95', 15.0, 5156),
  ('Teknik ve Operasyon Direktörü', 'Direktörlük hizmet süresi uyumu', 'Öncelik sınıfı hedefinde tamamlanan adımlar (ilk yanıt, uzman ataması, keşif, keşiften sonra teklif, ilerleme raporu) / vadesi gelen adımlar; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029); Beklemede işareti süresi düşülür', 'Dosya modülü statü ve zaman damgaları; görev/süre kayıtları', '≥ %90', 20.0, 5161),
  ('Teknik ve Operasyon Direktörü', 'Direktörlük ilk seferde kabul oranı', 'Ara/nihai kontrolde düzeltmesiz kabul edilen iş paketleri / kabul edilen iş paketleri; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-009, FR-KLT-008, FR-KLT-011 (ekran adımı: Dosya Kapanış; K-194)', '≥ %85', 20.0, 5162),
  ('Teknik ve Operasyon Direktörü', 'Garanti ve yeniden işlem oranı', 'Teknik uygunsuzluk nedeniyle tekrarlanan işler + izleme dönemindeki geçerli garanti bildirimleri / teslim edilen işler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-008, FR-KLT-012', '≤ %3', 15.0, 5163),
  ('Teknik ve Operasyon Direktörü', 'Dosya bütçe uyumu', 'Bütçe sapması ±%5 içinde kapanan dosyalar / kapanan dosyalar (dış neden kodlu sapmalar ayrı gösterilir); Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'Dosya bütçe–gerçekleşme kaydı, FR-TIC-007', '≥ %90', 15.0, 5164),
  ('Teknik ve Operasyon Direktörü', 'Kendi kademesinde onay süresi uyumu', 'Kademe bekleme süresi içinde sonuçlandırılan onay talepleri / kendisine gelen onay talepleri', 'Onay silsilesi zaman damgaları (FR-OPS-007 (ekran adımı: Onay Kaydı; K-194))', '≥ %95', 15.0, 5165),
  ('Teknik ve Operasyon Direktörü', 'Periyodik görev ve kapasite yönetimi', 'Zamanında tamamlanan periyodik görevler (sezon planı, TPL-02 karar takibi, kapasite istisna kararları 24 saat içinde) / vadesi gelen görevler', 'Periyodik iş takvimi, FR-KLT-013, kapasite ekranı', '%100', 15.0, 5166),
  ('Operasyon Müdürü', 'Müdürlük hizmet süresi uyumu', 'Öncelik hedefinde yapılan ilk yanıt, keşif planı, keşiften sonra teklif ve ilerleme raporları / vadesi gelenler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029); Beklemede süresi düşülür', 'Dosya modülü zaman damgaları; RP-RAP-001', '≥ %90', 25.0, 5171),
  ('Operasyon Müdürü', 'Gecikme müdahale hızı', '8 saat içinde Dosya Sorumlusuna iletilip 48 saat içinde yeni tarih ve gerekçeyle güncellenen Gecikmiş işaretli görevler / Gecikmiş işaretlenen görevler', 'Görev/süre kayıtları (Cilt III §12.7)', '≥ %95 (hedef öneri)', 15.0, 5172),
  ('Operasyon Müdürü', 'Atama süresi ve kapasite dengesi', 'Ağırlıklı ortalama: talebin ilk yanıt süresi dolmadan Dosya Sorumlusu atanan dosyalar / açılan dosyalar ve %80 uyarısına 8 saat içinde aksiyon alınan durumlar / uyarılar; %100 yükte atama 0', 'Atama zaman damgaları, YATONET 360 atama önerisi, kapasite ekranı', '≥ %95', 15.0, 5173),
  ('Operasyon Müdürü', 'Beklemede ve uzatma kuralına uyum', '10. gün eskalasyonu ve 45. gün kararı zamanında verilen + gerekçeli uzatılan işaretler / vadesi gelen işaretler', 'Beklemede işareti kayıtları (Ek II §1.7)', '%100', 15.0, 5174),
  ('Operasyon Müdürü', 'Kademe onay süresi uyumu', 'Kademe bekleme süresi içinde sonuçlandırılan, arz veya iade edilen talepler / kendisine gelen talepler', 'Onay silsilesi zaman damgaları', '≥ %95', 15.0, 5175),
  ('Operasyon Müdürü', 'Kayıt bütünlüğü (müdürlük)', 'Zorunlu formları eksiksiz kapanan dosyalar / kapanan dosyalar (Ek II §10.7 zorunlu form seti)', 'FR-RAP-001 (ekran adımı: Dosya Kapanış; K-194)', '≥ %98', 15.0, 5176),
  ('Dosya Sorumlusu', 'Süre uyumu', 'Öncelik hedefinde tamamlanan adımlar (ilk yanıt, keşif planı, keşiften sonra teklif, ilerleme raporu, kilometre taşları) / vadesi gelen adımlar; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029); Beklemede işareti süresi düşülür', 'Dosya modülü statü ve zaman damgaları; RP-RAP-001; iş emri kilometre taşları', '≥ %90', 30.0, 5181),
  ('Dosya Sorumlusu', 'Kalite (ilk seferde kabul, uygunsuzluk)', 'Ağırlıklı ortalama: ilk seferde kabul edilen iş paketleri / kabul edilen paketler ve uygunsuzluk (Minör/Majör/Kritik) sayısı başına düşüm; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-009, FR-KLT-008, FR-KLT-011 (ekran adımı: Dosya Kapanış; K-194)', 'İlk seferde kabul ≥ %85; Kritik uygunsuzluk 0', 25.0, 5182),
  ('Dosya Sorumlusu', 'Mali sonuç (marj, tahsilat süresi)', 'Ağırlıklı ortalama: gerçekleşen net marj / %23 hedef ve vadesinde tahsil edilen faturalar / kesilen faturalar (sigortada 30 gün, kurumsal müşteride sözleşme vadesi, bireyselde teslim günü); Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'Dosya bütçe–gerçekleşme, FR-TIC-010, ön muhasebe', 'Net marj %23; vadesinde tahsilat ≥ %90', 20.0, 5183),
  ('Dosya Sorumlusu', 'Müşteri ve şikâyet', 'Ağırlıklı ortalama: dosya kapanış memnuniyet puanı (FR-KLT-011 (ekran adımı: Dosya Kapanış; K-194)) ve şikâyetsiz kapanan dosya oranı (şikâyet yürütümü Strateji ve Paydaş İlişkileri Direktörlüğündedir; K-217)', 'Memnuniyet anketi → FR-KLT-011 (ekran adımı: Dosya Kapanış; K-194), FR-KLT-012 (K-205)', 'Memnuniyet ≥ 4/5; şikâyetsiz dosya ≥ %95', 15.0, 5184),
  ('Dosya Sorumlusu', 'Kayıt bütünlüğü', 'Zorunlu formları eksiksiz ve süresinde (e-posta ve telefon aktarımı 24 saat dahil) kapanan dosyalar / kapanan dosyalar', 'FR-RAP-001 (ekran adımı: Dosya Kapanış; K-194), kalite kapıları, denetim izi', '≥ %98', 10.0, 5185),
  ('Teknik Müdür', 'Müdürlük ilk seferde kabul oranı', 'Düzeltmesiz kabul edilen iş paketleri / kabul edilen iş paketleri; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-009, FR-KLT-008', '≥ %85', 25.0, 5191),
  ('Teknik Müdür', 'Garanti ve yeniden işlem oranı', 'Teknik uygunsuzluk nedeniyle tekrarlanan işler + geçerli garanti bildirimleri / teslim edilen işler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-008, FR-KLT-012', '≤ %3', 20.0, 5192),
  ('Teknik Müdür', 'Teknik atama ve süre uyumu', 'Ağırlıklı ortalama: öncelik süresinde yapılan Teknik Uzman atamaları ile ilk iş günü saat 12:00''ye kadar onaylanan nöbet atamaları / gerekenler ve öncelik hedefinde yapılan keşifler / vadesi gelenler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'Atama zaman damgaları, YATONET 360 atama önerisi, dosya modülü', '≥ %90', 15.0, 5193),
  ('Teknik Müdür', 'Keşif, kapsam ve teknik rapor onay süresi', 'Kademe bekleme süresinde sonuçlandırılan RP-RAP-002 ve FR-ONR-012 onayları / gelenler', 'Onay zaman damgaları', '≥ %95', 15.0, 5194),
  ('Teknik Müdür', 'Kalite planı zamanında onayı', 'İş emri serbest bırakılmadan onaylanan FR-KLT-014 ve FR-KLT-015 / iş emri açılan dosyalar', 'FR-KLT-014, FR-KLT-015, FR-OPS-008 zaman damgaları', '%100', 15.0, 5195),
  ('Teknik Müdür', 'Saha Koordinatörü zorunlu atama uyumu', 'Zorunlu koşulu (Kritik öncelik, sıcak iş/kapalı alan/kaldırma, çok firmalı saha, karaya alma, 5.000,00 EUR üzeri bedel) taşıyıp Saha Koordinatörü atanan dosyalar / zorunlu koşullu dosyalar', 'Atama kaydı, iş emri', '%100', 10.0, 5196),
  ('Teknik Uzman', 'Keşif raporu süresi', 'Keşiften sonra teklif süresi içinde (Kritik 1, Yüksek 2, Normal 5, Planlı 7 iş günü; K-217) onaya sunulan RP-RAP-002 / yapılan keşifler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'RP-RAP-002 ve keşif zaman damgaları', '≥ %90', 25.0, 5201),
  ('Teknik Uzman', 'Teknik rapor ilk seferde kabul', 'Teknik Müdür onayında revizyonsuz kabul edilen RP-RAP-002 ve FR-ONR-012 / sunulanlar; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'RP-RAP-002, FR-ONR-012 (ekran adımı: ortak kalem tablosu, onay Teknik Müdürde; K-194) sürüm geçmişi', '≥ %85', 20.0, 5202),
  ('Teknik Uzman', 'Onay sonrası ilave iş oranı', 'Onay sonrası FR-UYG-003 ile açılan ilave iş bedeli / onaylı teklif bedeli; müşteri tercihi kaynaklı ilave işler ile keşif raporunda önceden işaretlenmiş erişilemeyen alan/gizli hasar riskinden doğanlar hariç; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-UYG-003, FR-OPS-007 (ekran adımı: Onay Kaydı; K-194), RP-RAP-002', '≤ %10', 20.0, 5203),
  ('Teknik Uzman', 'Garanti ve yeniden işlem oranı', 'Teknik uygunsuzluk nedeniyle tekrarlanan işler + geçerli garanti bildirimleri / uzmanın serbest bıraktığı veya kabul ettiği işler; Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'FR-KLT-008, FR-KLT-012', '≤ %3', 20.0, 5204),
  ('Teknik Uzman', 'Kayıt bütünlüğü', 'Zorunlu teknik kayıtları (KL-TEK, FR-TEK-001 (ekran adımı: Keşif ekranı; K-194)/002, test formları, fotoğraf bağı) eksiksiz ve süresinde olan dosyalar / atandığı dosyalar', 'Kalite kapıları, FR-RAP-001 (ekran adımı: Dosya Kapanış; K-194), denetim izi', '≥ %98', 15.0, 5205),
  ('Saha Koordinatörü', 'Saha günlüğü kapanışı', 'Gün sonunda kapatılan saha günlükleri / sahada iş olan günler', 'Saha günlüğü zaman damgaları', '≥ %98', 20.0, 5211),
  ('Saha Koordinatörü', 'Çalışma izni ve İSG kontrol tamlığı', 'Geçerli izin belgesi yüklenmiş ve KL-ISG-001 tamamlanmış olarak başlatılan riskli işler / riskli işler', 'FR-ISG-001, KL-ISG-001, iş emri', '%100', 20.0, 5212),
  ('Saha Koordinatörü', 'Saha kilometre taşı uyumu', 'Onaylı tarihinde gerçekleşen saha kilometre taşları / vadesi gelenler (ilk ve revize plan birlikte izlenir); Σ(k×…)/Σk; k = dosya zorluk katsayısı 0,8–2,0 (Cilt I ¶2029)', 'İş emri programı, kilometre taşı kayıtları', '≥ %90', 20.0, 5213),
  ('Saha Koordinatörü', 'Güvenli yeniden başlatma', 'Yetkili doğrulama kaydıyla yeniden başlatılan durdurulmuş işler / durdurulan işler (kayıtsız yeniden başlatma 0)', 'İş durdurma ve yeniden başlatma kayıtları', '%100', 15.0, 5214),
  ('Saha Koordinatörü', 'Hakediş doğrulama süresi', 'Firma ilerleme bildiriminden itibaren 48 saat içinde doğrulanan hakedişler / bildirimler', 'FR-TIC-003 zaman damgaları', '≥ %95 (hedef öneri)', 15.0, 5215),
  ('Saha Koordinatörü', 'TPL-01 kayıt düzenliliği', 'TPL-01 kaydı bulunan saha günleri / sahada iş olan günler', 'Toplantı kayıtları', '%100', 10.0, 5216),
  ('Tedarik Uzmanı', 'Zamanında teslim oranı', 'İhtiyaç tarihinde veya öncesinde teslim edilen sipariş kalemleri / teslim tarihi gelen kalemler', 'FR-MLZ-002, FR-MLZ-003 zaman damgaları', '≥ %90', 25.0, 5221),
  ('Tedarik Uzmanı', 'Talepten siparişe süre', 'Teknik şartı tam talebin alınmasından siparişin onaya arzına kadar Kritik/Yüksek öncelikte 24 saat, diğerlerinde 72 saat içinde kalan talepler / talepler', 'FR-MLZ-001, FR-MLZ-002 zaman damgaları', '≥ %90 (hedef öneri)', 15.0, 5222),
  ('Tedarik Uzmanı', 'Tedarikçi sipariş kabul takibi', '48 saat içinde tedarikçice kabul edilen siparişler / verilen siparişler', 'Tedarikçi portalı sipariş kabul kaydı', '≥ %95', 15.0, 5223),
  ('Tedarik Uzmanı', 'İzlenebilirlik ve belge tamlığı', 'Seri/parti, sertifika, dosya ve montaj yeri bağı tam olan kalemler / teslim ve montaj kalemleri (K3–K4''te %100)', 'FR-MLZ-003, FR-MLZ-004, FR-MLZ-007', '≥ %98', 15.0, 5224),
  ('Tedarik Uzmanı', 'Seçim gerekçesi tamlığı', 'Karşılaştırılabilir teklif veya gerekçeli tek kaynak kaydı bulunan siparişler / siparişler', 'Tedarik modülü seçim kaydı', '%100', 15.0, 5225),
  ('Tedarik Uzmanı', 'Üçlü eşleştirme doğruluğu', 'Sipariş–teslim–fatura eşleşmesi hatasız tedarikçi faturaları ve ödeme dosyaları / iletilen faturalar ve ödeme dosyaları', 'FR-TIC-003, ön muhasebe tedarikçi cari', '≥ %98', 15.0, 5226);
-- Gösterge adlarında geçen eski rol adları eşlenir (ör. "Saha Sorumlusu ihtiyaç bildirimi"); ölçüm sorguları (karne_olcumler.ts) yeni adlarla eşleşir. Kayıt silinmez; aynı rolde yeni ad zaten varsa ad değişmez.
UPDATE karne_gosterge g SET gosterge = pg_temp.r01_metin(g.gosterge), hesap = pg_temp.r01_metin(g.hesap), veri_kaynagi = pg_temp.r01_metin(g.veri_kaynagi)
 WHERE g.gosterge IS DISTINCT FROM pg_temp.r01_metin(g.gosterge) AND NOT EXISTS (SELECT 1 FROM karne_gosterge x WHERE x.rol_adi = g.rol_adi AND x.gosterge = pg_temp.r01_metin(g.gosterge));
INSERT INTO karne_gosterge (rol_adi, gosterge, hesap, veri_kaynagi, hedef, agirlik, sira)
SELECT rol_adi, gosterge, hesap, veri_kaynagi, hedef, agirlik, sira FROM r01_karne
ON CONFLICT (rol_adi, gosterge) DO UPDATE SET hesap = EXCLUDED.hesap, veri_kaynagi = EXCLUDED.veri_kaynagi, hedef = EXCLUDED.hedef, agirlik = EXCLUDED.agirlik, sira = EXCLUDED.sira;
UPDATE karne_gosterge g SET agirlik = 0
 WHERE g.rol_adi IN (SELECT rol_adi FROM r01_karne) AND NOT EXISTS (SELECT 1 FROM r01_karne k WHERE k.rol_adi = g.rol_adi AND k.gosterge = g.gosterge) AND g.agirlik <> 0;
