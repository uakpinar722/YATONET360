-- 0646 geri dönüş (kısmi). Rol adları, birimler, rol durumları, kısıtlar ve ikiz görev planı R00'a döner.
-- Kayıt silinmez: göçün açtığı rol atamaları, taşınan iş kartı zincirleri, birleşen izinler ve R01 karne göstergeleri olduğu gibi kalır.
-- Tam geri dönüş göç öncesi alınan yedekten geri yükleme ile yapılır (kilavuz/GERI_YUKLEME_PROSEDURU.md).
UPDATE rol r SET rol_adi = x.eski, rol_sahibi_birim = x.birim, kademe = x.kademe
  FROM (VALUES
    ('Hukuk, Risk ve Uyum Direktörü', 'Hukuk ve Uyum Direktörü', 'Hukuk ve Uyum Direktörlüğü', 'Direktör'),
    ('Strateji ve Paydaş İlişkileri Direktörü', 'Strateji ve Kurumsal Gelişim Direktörü', 'Strateji ve Kurumsal Gelişim Direktörlüğü', 'Direktör'),
    ('Muhasebe ve Finans Uzmanı', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', 'Muhasebe ve Finans Müdürlüğü', 'Sorumlu'),
    ('İnsan Kaynakları Uzmanı', 'İnsan Kaynakları Sorumlusu', 'İnsan Kaynakları Müdürlüğü', 'Sorumlu'),
    ('İdari İşler Uzmanı', 'İdari İşler Sorumlusu', 'İdari İşler Müdürlüğü', 'Sorumlu'),
    ('Bilgi İşlem Uzmanı', 'Sistem Yöneticisi', 'Bilgi İşlem Müdürlüğü', 'Sistem Yöneticisi'),
    ('Paydaş Yönetimi Uzmanı', 'Sicil Sorumlusu', 'Firma Yönetimi Müdürlüğü', 'Sicil Sorumlusu'),
    ('Kalite Uzmanı', 'Kalite Uzmanı (Kalite Kontrolör)', 'Kalite Müdürlüğü', 'Kalite Uzmanı'),
    ('Risk Uzmanı', 'İç Denetçi', 'İç Denetim Müdürlüğü', 'Denetçi'),
    ('Müşteri ve Paydaş Gelişim Uzmanı', 'Müşteri ve Paydaş İlişkileri Müdür Yardımcısı', 'Müşteri ve Paydaş İlişkileri Müdürlüğü', 'Müdür Yardımcısı'),
    ('Saha Koordinatörü', 'Saha Sorumlusu', 'Teknik Müdürlük', 'Uzman'),
    ('Tedarik Uzmanı', 'Tedarik Sorumlusu', 'Tedarik Yönetimi Müdürlüğü', 'Tedarik Sorumlusu')
  ) x(yeni, eski, birim, kademe)
 WHERE r.rol_adi = x.yeni AND NOT EXISTS (SELECT 1 FROM rol y WHERE y.rol_adi = x.eski);
UPDATE rol SET rol_sahibi_birim = 'Hukuk ve Uyum Direktörlüğü', kademe = 'Hukuk ve Uyum Uzmanı' WHERE rol_adi = 'Hukuk ve Uyum Uzmanı';
UPDATE rol SET kademe = CASE rol_adi WHEN 'Dosya Sorumlusu' THEN 'Dosya Sorumlusu' ELSE 'Uzman' END WHERE rol_adi IN ('Dosya Sorumlusu', 'Teknik Uzman');
UPDATE rol SET rol_durumu = 'Aktif' WHERE rol_durumu = 'Kapalı' AND rol_adi IN ('Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Risk ve Kalite Direktörü', 'Muhasebe ve Finans Müdürü', 'Muhasebe ve Finans Müdür Yardımcısı',
  'Muhasebe ve Finans Yöneticisi', 'İnsan Kaynakları Müdürü', 'İdari İşler Müdürü', 'Bilgi İşlem Müdürü', 'Bilgi İşlem Müdür Yardımcısı', 'Bilgi İşlem Destek Sorumlusu', 'Firma Yönetimi Müdürü',
  'Firma Yönetimi Müdür Yardımcısı', 'Firma Yönetimi Yöneticisi', 'Kalite Müdürü', 'Kalite Müdür Yardımcısı', 'Kalite Yöneticisi', 'İSG Sorumlusu', 'İç Denetim Müdürü', 'Müşteri ve Paydaş İlişkileri Müdürü',
  'Operasyon Müdür Yardımcısı', 'Operasyon Yöneticisi', 'Teknik Müdür Yardımcısı', 'Teknik Yönetici', 'Tedarik Yönetimi Müdürü', 'Tedarik Müdür Yardımcısı', 'Tedarik Yöneticisi');
ALTER TABLE ikiz_gorev_plani DROP COLUMN IF EXISTS aktif;
ALTER TABLE dosya_ekibi_atamasi DROP CONSTRAINT IF EXISTS dosya_ekibi_atamasi_rol_check;
ALTER TABLE dosya_ekibi_atamasi ADD CONSTRAINT dosya_ekibi_atamasi_rol_check CHECK (rol IN ('Dosya Sorumlusu', 'Yedek Sorumlu', 'Operasyon Yöneticisi', 'Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Teknik Yönetici',
  'Saha Sorumlusu', 'Kalite Kontrolör', 'Yedek Kalite Kontrolör', 'Tedarik Sorumlusu', 'Operasyon Müdürü', 'Teknik Müdür', 'Saha Koordinatörü', 'Kalite Uzmanı', 'Yedek Kalite Uzmanı', 'Tedarik Uzmanı'));
ALTER TABLE dosya_yat_degeri_gorusu DROP CONSTRAINT IF EXISTS dosya_yat_degeri_gorusu_rol_check;
ALTER TABLE dosya_yat_degeri_gorusu ADD CONSTRAINT dosya_yat_degeri_gorusu_rol_check CHECK (rol IN ('Operasyon Yöneticisi', 'Teknik Yönetici', 'Operasyon Müdürü', 'Teknik Müdür'));
