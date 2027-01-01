-- ZK-1 A (CEO 01.01.2027): "Zorluk katsayısı disiplini" göstergesi Teknik Müdür karnesinden çıkar. Zorluk katsayısı artık teklif onayında program önerisiyle
-- dosyaya kendiliğinden yazılır (K32, SDL-4); girişi ölçmenin anlamı kalmadı. Gösterge silinmez: pasife alınır (aktif = false, ağırlık 0) ve arşiv tarihi yazılır.
-- Ağırlığı aynı karnedeki diğer etkin ve ağırlıklı göstergelere oranlı dağıtılır, karnenin toplam ağırlığı korunur (0668 deseni). Önceki değerler karne_gocu_0720'de.
-- Teknik Müdür rol oryantasyonu dersi (AKD-ORY-R01-19) aynı metne geçer (veri/sablon/akademi_dersleri.json); yeni sürüm okuma beyanı ister. Betik yeniden çalıştırılabilir.
ALTER TABLE karne_gosterge ADD COLUMN IF NOT EXISTS arsiv_tarihi date;
COMMENT ON COLUMN karne_gosterge.arsiv_tarihi IS 'ZK-1 (0720): göstergenin karneden çıkarıldığı (arşive alındığı) tarih; pasif göstergede dolu';
CREATE TABLE IF NOT EXISTS karne_gocu_0720 (kimlik uuid PRIMARY KEY, agirlik numeric(5,2) NOT NULL, aktif boolean NOT NULL);
COMMENT ON TABLE karne_gocu_0720 IS 'ZK-1 (0720): ağırlığı değişen karne göstergelerinin önceki ağırlığı ve etkinliği; geri dönüş betiği bunları yazar.';

CREATE TEMP TABLE k0720 ON COMMIT DROP AS
  SELECT kimlik, rol_adi, agirlik FROM karne_gosterge WHERE aktif AND gosterge = 'Zorluk katsayısı disiplini' AND rol_adi IN ('Teknik Müdür', 'Teknik Müdür Yardımcısı', 'Teknik Yönetici');
INSERT INTO karne_gocu_0720 (kimlik, agirlik, aktif) SELECT kimlik, agirlik, aktif FROM karne_gosterge WHERE rol_adi IN (SELECT rol_adi FROM k0720) ON CONFLICT (kimlik) DO NOTHING;
CREATE TEMP TABLE t0720 ON COMMIT DROP AS SELECT rol_adi, sum(agirlik) toplam FROM karne_gosterge WHERE aktif AND rol_adi IN (SELECT rol_adi FROM k0720) GROUP BY 1;

-- Oranlı dağıtım (yalnız diğer etkin ve ağırlıklı göstergesi olan karnede).
WITH p AS (SELECT rol_adi, sum(agirlik) w FROM k0720 GROUP BY 1),
     d AS (SELECT g.kimlik, g.rol_adi, g.agirlik, sum(g.agirlik) OVER (PARTITION BY g.rol_adi) s FROM karne_gosterge g
            WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM p) AND g.kimlik NOT IN (SELECT kimlik FROM k0720))
UPDATE karne_gosterge g SET agirlik = round(d.agirlik + p.w * d.agirlik / d.s, 2) FROM d JOIN p USING (rol_adi) WHERE g.kimlik = d.kimlik AND p.w > 0;
UPDATE karne_gosterge g SET aktif = false, agirlik = 0, arsiv_tarihi = current_date FROM k0720 k
 WHERE g.kimlik = k.kimlik AND (k.agirlik = 0 OR EXISTS (SELECT 1 FROM karne_gosterge x WHERE x.rol_adi = k.rol_adi AND x.aktif AND x.agirlik > 0 AND x.kimlik NOT IN (SELECT kimlik FROM k0720)));
UPDATE karne_gosterge g SET aktif = false, arsiv_tarihi = coalesce(g.arsiv_tarihi, current_date) FROM k0720 k WHERE g.kimlik = k.kimlik AND g.aktif;
-- Yuvarlama farkı karnenin en büyük ağırlıklı etkin göstergesine eklenir; toplam ağırlık değişmez.
WITH f AS (SELECT t.rol_adi, t.toplam - (SELECT sum(agirlik) FROM karne_gosterge x WHERE x.rol_adi = t.rol_adi AND x.aktif) fark FROM t0720 t),
     b AS (SELECT DISTINCT ON (g.rol_adi) g.rol_adi, g.kimlik FROM karne_gosterge g WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM t0720) ORDER BY g.rol_adi, g.agirlik DESC, g.sira)
UPDATE karne_gosterge g SET agirlik = g.agirlik + f.fark FROM f JOIN b USING (rol_adi) WHERE g.kimlik = b.kimlik AND f.fark <> 0;

-- Teknik Müdür rol oryantasyonu dersi (ZK-1 ve K32: zorluk katsayısı kendiliğinden, karnede ölçülmez).
UPDATE akademi_ders SET icerik = replace(replace(replace(replace(replace(icerik, $Z$dosya zorluk katsayısını belirler, A sınıfı$Z$, $Z$programın önerdiği dosya zorluk katsayısını gerektiğinde düzeltir, A sınıfı$Z$), $Z$Dosya zorluk katsayısını (0,8–2,0) teklif onayında öncelik, branş sayısı, kabul sınıfı, tutar bandı, erişim ve lokasyon güçlüğü ile gizli hasar ölçütlerine göre belirler; gerekçesiyle en fazla bir kez revize eder.$Z$, $Z$Dosya zorluk katsayısını (0,8–2,0) teklif onayında program öncelik, branş sayısı, kabul sınıfı ve tutar bandına göre kendiliğinden yazar; erişim ve lokasyon güçlüğü veya gizli hasar farklıysa Teknik Müdür dosyanın Zorluk Katsayısı bölümünde gerekçesiyle düzeltir (en fazla bir kez revize).$Z$), $Z$Teklif onayına gelen dosyalarda zorluk katsayısını 8 saat içinde belirler.$Z$, $Z$Zorluk katsayısı için ayrı görev ve süre yoktur; katsayı karnede ayrıca ölçülmez (ZK-1).$Z$), $Z$Dosya zorluk katsayısını belirleme ve bir kez revize etme$Z$, $Z$Programın önerdiği dosya zorluk katsayısını düzeltme ve bir kez revize etme$Z$), $Z$Fiyat Teklifi (zorluk katsayısı girişi)$Z$, $Z$Fiyat Teklifi$Z$),
  surum = surum + 1, degisiklik_notu = 'ZK-1 (CEO 01.01.2027): zorluk katsayısı program önerisiyle kendiliğinden yazılır; Teknik Müdür gerekirse düzeltir, karnede ayrıca ölçülmez.'
  WHERE kod = 'AKD-ORY-R01-19' AND icerik LIKE '%zorluk katsayısını 8 saat içinde belirler%';
