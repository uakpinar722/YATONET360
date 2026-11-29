-- YG-279: nöbet çizelgesinde BT katmanı (BT ve Firma Yönetimi Direktörü; Bilgi İşlem Müdürü atandığında dönüşümlü). D1 uygulama hatası mesai dışında nöbetçi BT'ye düşer.
ALTER TABLE nobet_vardiyasi DROP CONSTRAINT nobet_vardiyasi_katman_check;
ALTER TABLE nobet_vardiyasi ADD CONSTRAINT nobet_vardiyasi_katman_check CHECK (katman IN ('Dosya Sorumlusu', 'Teknik Uzman', 'Yönetici', 'BT'));
