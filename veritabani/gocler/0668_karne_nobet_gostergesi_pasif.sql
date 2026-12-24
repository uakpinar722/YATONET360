-- NBT-K2 A (CEO 24.12.2026): "Yönetici nöbeti yanıt süresi" göstergesi Operasyon Müdürü ve Teknik Müdür karnelerinden kalkar (NBT-1: Müdürler nöbet zincirinde değildir).
-- Gösterge silinmez, pasife alınır (aktif = false, ağırlık 0); ağırlığı aynı karnedeki diğer etkin ve ağırlıklı göstergelere oranlı dağıtılır, karnenin toplam ağırlığı korunur.
-- R01 öncesi adlarıyla kalan eski rol satırları (Operasyon Yöneticisi, Operasyon Müdür Yardımcısı, Teknik Müdür Yardımcısı, Teknik Yönetici) da aynı kuralla pasife alınır.
-- Önceki ağırlıklar karne_gocu_0668'de saklanır. Betik yeniden çalıştırılabilir.
ALTER TABLE karne_gosterge ADD COLUMN IF NOT EXISTS aktif boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN karne_gosterge.aktif IS 'NBT-K2 (0668): pasif gösterge karnede hesaplanmaz ve gösterilmez; kayıt silinmez.';
CREATE TABLE IF NOT EXISTS karne_gocu_0668 (kimlik uuid PRIMARY KEY, agirlik numeric(5,2) NOT NULL, aktif boolean NOT NULL);
COMMENT ON TABLE karne_gocu_0668 IS 'NBT-K2 (0668): ağırlığı değişen karne göstergelerinin önceki ağırlığı; geri dönüş betiği bunları yazar.';

CREATE TEMP TABLE k0668 ON COMMIT DROP AS
  SELECT kimlik, rol_adi, agirlik FROM karne_gosterge
   WHERE aktif AND gosterge = 'Yönetici nöbeti yanıt süresi'
     AND rol_adi IN ('Operasyon Müdürü', 'Teknik Müdür', 'Operasyon Yöneticisi', 'Operasyon Müdür Yardımcısı', 'Teknik Müdür Yardımcısı', 'Teknik Yönetici');
INSERT INTO karne_gocu_0668 (kimlik, agirlik, aktif) SELECT kimlik, agirlik, aktif FROM karne_gosterge WHERE rol_adi IN (SELECT rol_adi FROM k0668) ON CONFLICT (kimlik) DO NOTHING;
CREATE TEMP TABLE t0668 ON COMMIT DROP AS SELECT rol_adi, sum(agirlik) toplam FROM karne_gosterge WHERE aktif AND rol_adi IN (SELECT rol_adi FROM k0668) GROUP BY 1;

-- Oranlı dağıtım (yalnız diğer etkin ve ağırlıklı göstergesi olan karnede; yoksa ağırlık yerinde kalır, gösterge yine pasife alınır).
WITH p AS (SELECT rol_adi, sum(agirlik) w FROM k0668 GROUP BY 1),
     d AS (SELECT g.kimlik, g.rol_adi, g.agirlik, sum(g.agirlik) OVER (PARTITION BY g.rol_adi) s FROM karne_gosterge g
            WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM p) AND g.kimlik NOT IN (SELECT kimlik FROM k0668))
UPDATE karne_gosterge g SET agirlik = round(d.agirlik + p.w * d.agirlik / d.s, 2) FROM d JOIN p USING (rol_adi) WHERE g.kimlik = d.kimlik;
UPDATE karne_gosterge g SET aktif = false, agirlik = 0 FROM k0668 k
 WHERE g.kimlik = k.kimlik AND EXISTS (SELECT 1 FROM karne_gosterge x WHERE x.rol_adi = k.rol_adi AND x.aktif AND x.agirlik > 0 AND x.kimlik NOT IN (SELECT kimlik FROM k0668));
UPDATE karne_gosterge g SET aktif = false FROM k0668 k WHERE g.kimlik = k.kimlik AND g.aktif;
-- Yuvarlama farkı karnenin en büyük ağırlıklı etkin göstergesine eklenir; toplam ağırlık değişmez.
WITH f AS (SELECT t.rol_adi, t.toplam - (SELECT sum(agirlik) FROM karne_gosterge x WHERE x.rol_adi = t.rol_adi AND x.aktif) fark FROM t0668 t),
     b AS (SELECT DISTINCT ON (g.rol_adi) g.rol_adi, g.kimlik FROM karne_gosterge g WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM t0668) ORDER BY g.rol_adi, g.agirlik DESC, g.sira)
UPDATE karne_gosterge g SET agirlik = g.agirlik + f.fark FROM f JOIN b USING (rol_adi) WHERE g.kimlik = b.kimlik AND f.fark <> 0;
