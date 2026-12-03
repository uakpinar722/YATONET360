-- YG-1177: kişisel veri taşıyan 0565 tablolarında bilgi sınıfı (Kamuya Açık olamaz).
ALTER TABLE paydas_kaydi ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT paydas_kaydi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
ALTER TABLE numara_dogrulama ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT numara_dogrulama_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
