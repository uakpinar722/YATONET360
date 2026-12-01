-- YG-1177: reddedilen webhook tesliminin kaynak adresi kişisel veri sayılır; kayıt Gizli sınıfta tutulur.
ALTER TABLE entegrasyon_olayi_reddi ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT entegrasyon_olayi_reddi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
