-- YG-1177: teslim kaydı kişisel veri taşıyan gelen e-postaya bağlandığından (0575) bilgi sınıfı taşır; Kamuya Açık olamaz.
ALTER TABLE teslim_kaydi ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT teslim_kaydi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
