-- YG-1163 (CEO 01.12.2026 "işi gerektirene açık"): kişisel veri dosya ekibine ve işi gerektiren role açık, diğerlerine maskeli (son 2 hane).
-- Kapsam 'Dosya' olan kural yalnız dosya ekranı yanıtlarında, dosya ekibinde olmayan LGM personeline uygulanır; hesap sahibinin kendi bilgisi ve portallar etkilenmez.
-- TC kimlik numarası YG-1164 gereği her ekranda maskeli kalır.
ALTER TABLE alan_erisim_kurali ADD COLUMN kapsam text NOT NULL DEFAULT 'Genel' CHECK (kapsam IN ('Genel', 'Dosya')), ADD COLUMN dosya_ekibine_acik boolean NOT NULL DEFAULT false;
INSERT INTO alan_erisim_kurali (alan, davranis, yasak_gruplar, yalniz_roller, aciklama, kapsam, dosya_ekibine_acik) VALUES
  ('vergi_no', 'Maskele', '{}', '{Muhasebe ve Finans Sorumlusu (Ticari Sorumlu),Muhasebe ve Finans Yöneticisi,Muhasebe ve Finans Müdür Yardımcısı,Muhasebe ve Finans Müdürü,Ticari İşler Direktörü,Genel Müdür Yardımcısı,CEO,Sicil Sorumlusu,Firma Yönetimi Müdürü}', 'Vergi numarası mali ve sicil rollerine ve dosya ekibine açık (YG-1163)', 'Genel', true)
ON CONFLICT (alan) DO NOTHING;
INSERT INTO alan_erisim_kurali (alan, davranis, yasak_gruplar, yalniz_roller, aciklama, kapsam, dosya_ekibine_acik)
SELECT a, 'Maskele', '{}', '{CEO,Genel Müdür Yardımcısı,Teknik ve Operasyon Direktörü,Operasyon Müdürü,Operasyon Müdür Yardımcısı,Ticari İşler Direktörü,Muhasebe ve Finans Müdürü,Müşteri ve Paydaş İlişkileri Müdürü,Müşteri ve Paydaş İlişkileri Müdür Yardımcısı,Hukuk ve Uyum Direktörü}',
  'Dosyadaki kişinin iletişim bilgisi dosya ekibine ve işi gerektiren role açık (YG-1163)', 'Dosya', true
FROM unnest(ARRAY['telefon', 'cep_telefonu', 'eposta', 'e_posta', 'adres']) a
ON CONFLICT (alan) DO NOTHING;
