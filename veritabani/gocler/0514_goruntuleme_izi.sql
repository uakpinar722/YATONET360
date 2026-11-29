-- YG-1109: oturumlu her başarılı okuma (GET) görüntüleme izine yazılır; hassas uç noktalar zincirli denetim izinde kalır (YG-1184). Süre LOG-2.
CREATE TABLE goruntuleme_izi (
  kimlik bigserial PRIMARY KEY, zaman timestamptz NOT NULL DEFAULT now(), aktor_ref text NOT NULL, oturum_ref text, yol text NOT NULL, nesne text, adres text,
  bilgi_sinifi text NOT NULL DEFAULT 'Gizli' CONSTRAINT goruntuleme_izi_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'))
);
CREATE INDEX goruntuleme_izi_aktor ON goruntuleme_izi (aktor_ref, zaman DESC);
CREATE INDEX goruntuleme_izi_nesne ON goruntuleme_izi (nesne, zaman DESC) WHERE nesne IS NOT NULL;
GRANT SELECT, INSERT, DELETE ON goruntuleme_izi TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE goruntuleme_izi_kimlik_seq TO yatonet_uygulama;
INSERT INTO degisiklik_izi_disi (tablo, neden) VALUES ('goruntuleme_izi', 'Yalnız eklenen okuma izi; değişmez');
