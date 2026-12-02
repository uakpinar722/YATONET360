-- YG-809, YG-1336: Harita Katmanı (Alan Sözlüğü harita_katmani; LST_HARITA_KATMANI). Operasyon haritası LGM sunucusunda çizilir; dış harita servisi kullanılmaz.
-- gorebilen_roller boşsa katman tüm LGM iç rollerine açıktır; saha personeli katmanı yalnız sayılan rollere ve mesai saatinde açılır. Firma adı is_gorunumu.firmaAdiGorur kuralıyla gösterilir.
CREATE TABLE harita_katmani (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), olusturma_zamani timestamptz NOT NULL DEFAULT now(), olusturan text NOT NULL DEFAULT 'Sistem', guncelleme_zamani timestamptz, surum integer NOT NULL DEFAULT 1,
  katman text NOT NULL UNIQUE CHECK (katman IN ('Devam eden işler', 'İş Birliği Firmaları', 'Bağlama noktaları', 'Kapasite doluluğu', 'Süresi aşılan veya Beklemede dosyalar', 'Saha personeli')),
  sira integer NOT NULL, gorebilen_roller text[] NOT NULL DEFAULT '{}', firma_adi_gorunur text, esik_renk_kurali text, veri_kaynagi text NOT NULL, zaman_kisiti text
);
INSERT INTO harita_katmani (katman, sira, gorebilen_roller, firma_adi_gorunur, esik_renk_kurali, veri_kaynagi, zaman_kisiti) VALUES
  ('Devam eden işler', 1, '{}', NULL, NULL, 'Açık dosyalar; konum bulunduğu tesis kaydından, il bazında toplanır (iş sayısı, öncelik dağılımı, Beklemede sayısı)', NULL),
  ('İş Birliği Firmaları', 2, '{}', 'Firma Yönetimi ve Operasyon Müdürlükleri, üst yönetim, Bilgi Teknolojileri ve Firma Yönetimi Direktörü', 'Ağ statüsüne göre renk (firma haritası)', 'Kuruluş ve firma tesisi ana verisi', NULL),
  ('Bağlama noktaları', 3, '{}', NULL, NULL, 'Bağlama noktası ana verisi', NULL),
  ('Kapasite doluluğu', 4, '{}', 'Firma Yönetimi ve Operasyon Müdürlükleri, üst yönetim, Bilgi Teknolojileri ve Firma Yönetimi Direktörü', '%80 ve üzeri sarı, %100 ve üzeri kırmızı', 'Aktif Çözüm Ortağının aktif iş emri / iş kapasitesi', NULL),
  ('Süresi aşılan veya Beklemede dosyalar', 5, '{}', NULL, NULL, 'Açık Beklemede işareti veya hedef bitişi geçmiş aktif iş emri bulunan dosyalar; özet kart: no, statü, öncelik, sorumlu, son işlem, hedef tarih', NULL),
  ('Saha personeli', 6, '{CEO,"Genel Müdür Yardımcısı","Teknik ve Operasyon Direktörü","Operasyon Müdürü","Operasyon Yöneticisi","Teknik Müdür","Teknik Yönetici"}', NULL, NULL, 'Saha konum kaydı (son 12 saat, kişi başına son konum)', 'Yalnız mesai saatinde; konum 1 yıl saklanır');
GRANT SELECT ON harita_katmani TO yatonet_uygulama;
