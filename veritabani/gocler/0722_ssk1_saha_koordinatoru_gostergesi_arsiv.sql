-- SSK-1 A (CEO 01.01.2027): "Saha Koordinatörü zorunlu atama uyumu" göstergesi Teknik Müdür karnesinden çıkar. SK-1 A ile zorunlu atama kartı kalktı; Saha Koordinatörü
-- atanmamışsa Dosya Sorumlusu yürütür, ölçülecek zorunluluk kalmadı. Gösterge silinmez: pasife alınır (aktif = false, ağırlık 0), arşiv tarihi yazılır; ağırlığı aynı karnedeki
-- diğer etkin ve ağırlıklı göstergelere oranlı dağıtılır, toplam korunur (0668/0720 deseni; önceki değerler karne_gocu_0722). R00 adı (Saha Sorumlusu) da kapsanır.
-- Saha Koordinatörü rol oryantasyonu dersi (AKD-ORY-R01-21) SK-1'e göre güncellenir (veri/sablon/akademi_dersleri.json); yeni sürüm okuma beyanı ister. Betik yeniden çalıştırılabilir.
ALTER TABLE karne_gosterge ADD COLUMN IF NOT EXISTS arsiv_tarihi date;
CREATE TABLE IF NOT EXISTS karne_gocu_0722 (kimlik uuid PRIMARY KEY, agirlik numeric(5,2) NOT NULL, aktif boolean NOT NULL);
COMMENT ON TABLE karne_gocu_0722 IS 'SSK-1 (0722): ağırlığı değişen karne göstergelerinin önceki ağırlığı ve etkinliği; geri dönüş betiği bunları yazar.';

CREATE TEMP TABLE k0722 ON COMMIT DROP AS SELECT kimlik, rol_adi, agirlik FROM karne_gosterge WHERE aktif AND gosterge IN ('Saha Koordinatörü zorunlu atama uyumu', 'Saha Sorumlusu zorunlu atama uyumu');
INSERT INTO karne_gocu_0722 (kimlik, agirlik, aktif) SELECT kimlik, agirlik, aktif FROM karne_gosterge WHERE rol_adi IN (SELECT rol_adi FROM k0722) ON CONFLICT (kimlik) DO NOTHING;
CREATE TEMP TABLE t0722 ON COMMIT DROP AS SELECT rol_adi, sum(agirlik) toplam FROM karne_gosterge WHERE aktif AND rol_adi IN (SELECT rol_adi FROM k0722) GROUP BY 1;
WITH p AS (SELECT rol_adi, sum(agirlik) w FROM k0722 GROUP BY 1),
     d AS (SELECT g.kimlik, g.rol_adi, g.agirlik, sum(g.agirlik) OVER (PARTITION BY g.rol_adi) s FROM karne_gosterge g
            WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM p) AND g.kimlik NOT IN (SELECT kimlik FROM k0722))
UPDATE karne_gosterge g SET agirlik = round(d.agirlik + p.w * d.agirlik / d.s, 2) FROM d JOIN p USING (rol_adi) WHERE g.kimlik = d.kimlik AND p.w > 0;
UPDATE karne_gosterge g SET aktif = false, agirlik = 0, arsiv_tarihi = current_date FROM k0722 k
 WHERE g.kimlik = k.kimlik AND (k.agirlik = 0 OR EXISTS (SELECT 1 FROM karne_gosterge x WHERE x.rol_adi = k.rol_adi AND x.aktif AND x.agirlik > 0 AND x.kimlik NOT IN (SELECT kimlik FROM k0722)));
UPDATE karne_gosterge g SET aktif = false, arsiv_tarihi = coalesce(g.arsiv_tarihi, current_date) FROM k0722 k WHERE g.kimlik = k.kimlik AND g.aktif;
WITH f AS (SELECT t.rol_adi, t.toplam - (SELECT sum(agirlik) FROM karne_gosterge x WHERE x.rol_adi = t.rol_adi AND x.aktif) fark FROM t0722 t),
     b AS (SELECT DISTINCT ON (g.rol_adi) g.rol_adi, g.kimlik FROM karne_gosterge g WHERE g.aktif AND g.agirlik > 0 AND g.rol_adi IN (SELECT rol_adi FROM t0722) ORDER BY g.rol_adi, g.agirlik DESC, g.sira)
UPDATE karne_gosterge g SET agirlik = g.agirlik + f.fark FROM f JOIN b USING (rol_adi) WHERE g.kimlik = b.kimlik AND f.fark <> 0;

UPDATE akademi_ders SET icerik = replace(icerik, $Z$Zorunlu koşullardan biri oluşunca (ör. iş bedelinin eşiği aşması, sahada birden fazla firma, çekek, yüksek riskli çalışma) Teknik Müdüre “Saha Koordinatörünü Ata” kartı düşer.$Z$, $Z$Saha Koordinatörü gerektiren koşullarda (ör. iş bedelinin eşiği aşması, sahada birden fazla firma, çekek, yüksek riskli çalışma) Teknik Müdür panosunda öneri görünür; ayrı kart açılmaz. Saha Koordinatörü atanmamışsa saha koordinasyonunu ve hakediş doğrulamasını Dosya Sorumlusu yürütür (SK-1).$Z$),
  surum = surum + 1, degisiklik_notu = 'SK-1, SSK-1 (CEO 01.01.2027): Saha Koordinatörünü Ata kartı kalktı; atanmamışsa Dosya Sorumlusu yürütür.'
  WHERE kod = 'AKD-ORY-R01-21' AND icerik LIKE '%Teknik Müdüre “Saha Koordinatörünü Ata” kartı düşer%';
