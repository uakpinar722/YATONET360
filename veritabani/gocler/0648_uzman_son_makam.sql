-- EKS6-T1 (CEO 20.12.2026, R01 "uzmanlar onay vermez"): son (karar veren) makamı Uzman kademesindeki rol olan açık onay kartları rolün bağlı olduğu makama aktarılır.
-- Bağlı makam koddaki onayMakami tanımıyla aynıdır: aynı birimin Müdürü, yoksa aynı birimin Direktörü (ör. Muhasebe ve Finans Uzmanı → Ticari İşler Direktörü).
-- Görev ayrılığı: bağlı makamın rolü kaydı hazırlayan kişide de varsa makam Genel Müdür Yardımcısıdır (zinciriDuzelt kuralı).
-- Makam zincirin sonuna eklenir. Kart şu an uzmanın son kademesinde bekliyorsa yeni makama geçer (eski kuralda uzmanın kararı son onaydı; artık onay makamdadır);
-- uzman kademesine henüz gelmemiş kartta uzman ara kademede kontrol eder. Bağlı makam zincirde zaten varsa kart elle incelenmek üzere bırakılır (aynı makam iki kademede karar vermez).
-- Her aktarım denetim izine yazılır (eski ve yeni zincir, kademe). Kayıt silinmez.
WITH aday AS (
  SELECT k.kimlik, k.zincir, k.kademe, k.durum, k.hazirlayan_ref, u.kimlik AS uzman,
    coalesce((SELECT m.kimlik FROM rol m WHERE m.rol_sahibi_birim = u.rol_sahibi_birim AND m.kademe = 'Müdür' AND m.kimlik <> u.kimlik AND m.rol_durumu <> 'Kapalı' ORDER BY m.kimlik LIMIT 1),
             (SELECT m.kimlik FROM rol m WHERE m.rol_sahibi_birim = u.rol_sahibi_birim AND m.kademe = 'Direktör' AND m.kimlik <> u.kimlik AND m.rol_durumu <> 'Kapalı' ORDER BY m.kimlik LIMIT 1)) AS ust
  FROM is_karti k JOIN rol u ON u.kimlik = k.zincir[cardinality(k.zincir)]
  WHERE k.kategori = 'onay' AND k.durum IN ('Bekliyor', 'İade Edildi') AND u.kademe = 'Uzman'
), hedef AS (
  SELECT a.*, CASE WHEN a.hazirlayan_ref IS NOT NULL AND EXISTS (SELECT 1 FROM rol_atamasi x WHERE x.kullanici_ref = a.hazirlayan_ref AND x.rol_ref = a.ust AND x.atama_durumu = 'Aktif')
                   THEN (SELECT kimlik FROM rol WHERE rol_adi = 'Genel Müdür Yardımcısı') ELSE a.ust END AS makam
  FROM aday a WHERE a.ust IS NOT NULL
), guncel AS (
  UPDATE is_karti k SET zincir = array_append(k.zincir, h.makam),
    kademe = CASE WHEN k.durum = 'Bekliyor' AND k.kademe = cardinality(k.zincir) - 1 THEN cardinality(k.zincir) ELSE k.kademe END,
    kademe_zamani = CASE WHEN k.durum = 'Bekliyor' AND k.kademe = cardinality(k.zincir) - 1 THEN now() ELSE k.kademe_zamani END
  FROM hedef h WHERE k.kimlik = h.kimlik AND NOT (h.makam = ANY (h.zincir))
  RETURNING k.kimlik, k.tur, h.zincir AS eski_zincir, h.kademe AS eski_kademe, k.zincir AS yeni_zincir, k.kademe AS yeni_kademe
)
INSERT INTO denetim_izi (aktor_ref, eylem, nesne_turu, nesne_kimligi, eski_deger, yeni_deger, kaynak_kanal, sonuc, gerekce, butunluk_degeri)
SELECT NULL, 'Uzman Son Makam Direktöre Aktarıldı', g.tur, g.kimlik::text, jsonb_build_object('zincir', to_jsonb(g.eski_zincir), 'kademe', g.eski_kademe), jsonb_build_object('zincir', to_jsonb(g.yeni_zincir), 'kademe', g.yeni_kademe),
  'Sistem', 'Başarılı', 'EKS6-T1 (CEO 20.12.2026, R01): uzmanlar onay vermez; son onay rolün bağlı olduğu makama aktarıldı (0648).', ''
FROM guncel g;
-- Göç sözleşmesi (YG-1123): veri aktarımının uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN is_karti.zincir IS 'Onay makamları sırası. EKS6-T1 (0648): son makam Uzman kademesinde olamaz; rolün bağlı olduğu makam sona eklenir.';
