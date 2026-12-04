-- YG-1270: nesne depolamaya eşitlenen içerik adresli belge anahtarları (aynı anahtar üzerine yazılmaz).
CREATE TABLE nesne_depo_kaydi (anahtar text PRIMARY KEY, kova text NOT NULL, zaman timestamptz NOT NULL DEFAULT now());
CREATE TRIGGER nesne_depo_kaydi_iz AFTER UPDATE OR DELETE ON nesne_depo_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON nesne_depo_kaydi TO yatonet_uygulama;
