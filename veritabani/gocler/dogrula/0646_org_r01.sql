-- R01: 22 rolün tamamı etkin (rol tablosu doluysa; temiz kurulumda roller göçlerden sonra yüklenir).
SELECT NOT EXISTS (SELECT 1 FROM rol) OR (SELECT count(*) FROM rol WHERE rol_durumu = 'Aktif' AND rol_adi IN ('CEO', 'CEO Asistanı', 'Genel Müdür Yardımcısı', 'Ticari İşler Direktörü', 'Muhasebe ve Finans Uzmanı', 'İnsan Kaynakları Uzmanı',
  'İdari İşler Uzmanı', 'Bilgi İşlem Uzmanı', 'Hukuk, Risk ve Uyum Direktörü', 'Hukuk ve Uyum Uzmanı', 'Risk Uzmanı', 'Kalite Uzmanı', 'Strateji ve Paydaş İlişkileri Direktörü',
  'Müşteri ve Paydaş Gelişim Uzmanı', 'Paydaş Yönetimi Uzmanı', 'Teknik ve Operasyon Direktörü', 'Operasyon Müdürü', 'Dosya Sorumlusu', 'Teknik Müdür', 'Teknik Uzman', 'Saha Koordinatörü', 'Tedarik Uzmanı')) = 22 AS tamam,
  'R01: 22 rol etkin' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM rol WHERE rol_durumu = 'Aktif' AND rol_adi IN ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Risk ve Kalite Direktörü', 'Muhasebe ve Finans Müdürü', 'Kalite Müdürü', 'Operasyon Yöneticisi', 'Teknik Yönetici', 'Saha Sorumlusu', 'Tedarik Yönetimi Müdürü')) AS tamam,
  'R01: eski roller kapalı' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM rol_atamasi a JOIN rol r ON r.kimlik = a.rol_ref WHERE r.rol_durumu = 'Kapalı' AND a.atama_durumu = 'Aktif') AS tamam, 'R01: kapalı rolde etkin atama kalmadı' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.durum IN ('Bekliyor', 'İade Edildi')
  AND (k.zincir && (SELECT coalesce(array_agg(kimlik), '{}') FROM rol WHERE rol_durumu = 'Kapalı') OR k.sahip_rol_ref IN (SELECT kimlik FROM rol WHERE rol_durumu = 'Kapalı'))) AS tamam, 'R01: bekleyen iş kartında kapalı rol kalmadı' AS ad;
SELECT (SELECT count(*) FROM ikiz_gorev_plani WHERE aktif) = 17 AS tamam, 'R01: İKZ-2 ikiz görev planı' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM (SELECT rol_adi, sum(agirlik) t FROM karne_gosterge WHERE rol_adi IN (SELECT DISTINCT rol_adi FROM karne_gosterge WHERE sira BETWEEN 5010 AND 5229) GROUP BY rol_adi) x WHERE x.t <> 100) AS tamam,
  'R01: karne ağırlıkları %100' AS ad;
SELECT NOT EXISTS (SELECT 1 FROM eposta_kutusu WHERE 'Paydaş Yönetimi Uzmanı' <> ALL (ek_roller) AND kod = 'info') AS tamam, 'R01: e-posta kutuları' AS ad;
