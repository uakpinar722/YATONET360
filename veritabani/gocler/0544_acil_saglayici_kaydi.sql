-- YG-274: AC iş emri kapanışında sağlayıcı (Çözüm Ortağı) portaldan sonuç kaydını girer: yapılan işlem, kullanılan kaynak, riskin son durumu,
-- devam önerisi, öncesi/sonrası fotoğraflar ve tanıklı erişim kaydı (kaptan yokken marina refakati). Nöbetçi devam / kapat kararını acil kapanışta verir.
CREATE TABLE acil_saglayici_kaydi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), is_emri_ref uuid NOT NULL UNIQUE REFERENCES is_emri (kimlik), dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  yapilan_islem text NOT NULL, kullanilan_kaynak text NOT NULL, risk_son_durum text NOT NULL,
  devam_onerisi text NOT NULL CHECK (devam_onerisi IN ('Esas Onarıma Devam', 'Kapatılabilir')),
  once_fotograflar uuid[] NOT NULL CHECK (cardinality(once_fotograflar) > 0), sonra_fotograflar uuid[] NOT NULL CHECK (cardinality(sonra_fotograflar) > 0),
  erisim_sekli text NOT NULL CHECK (erisim_sekli IN ('Kaptan Gözetiminde', 'Yat Sahibi Gözetiminde', 'Yetkili Temsilci Gözetiminde', 'Marina Refakatinde')),
  tanik_adi text NOT NULL, tanik_gorevi text NOT NULL, giris_zamani timestamptz NOT NULL, cikis_zamani timestamptz NOT NULL CHECK (cikis_zamani >= giris_zamani),
  giren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now(),
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT acil_saglayici_kaydi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'))
);
GRANT SELECT, INSERT ON acil_saglayici_kaydi TO yatonet_uygulama;
CREATE TRIGGER acil_saglayici_kaydi_iz AFTER UPDATE OR DELETE ON acil_saglayici_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
