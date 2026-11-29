-- YG-1142: ortak hizmet çağrıları amaç ve veri sınıfıyla kayıt altına alınır. Arama ve rapor okumaları görüntüleme izine hizmet ve amaçla,
-- bildirimler amaç (olay türü) ve veri sınıfıyla (dosyaya bağlı bildirim Gizli) yazılır.
ALTER TABLE goruntuleme_izi ADD COLUMN hizmet text CHECK (hizmet IN ('Arama', 'Rapor')), ADD COLUMN amac text;
ALTER TABLE bildirim ADD COLUMN amac text,
  ADD COLUMN bilgi_sinifi text NOT NULL DEFAULT 'Kurumsal' CONSTRAINT bildirim_bilgi_sinifi_kisisel CHECK (bilgi_sinifi IN ('Kurumsal', 'Gizli', 'Kritik'));
CREATE FUNCTION bildirim_sinifla() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.amac := coalesce(NEW.amac, nullif(split_part(coalesce(NEW.olay_anahtari, ''), ':', 1), ''));
  IF NEW.dosya_ref IS NOT NULL AND NEW.bilgi_sinifi = 'Kurumsal' THEN NEW.bilgi_sinifi := 'Gizli'; END IF;
  RETURN NEW;
END $$;
-- Tetikleyiciler ad sırasıyla çalışır: bildirim_bagla (dosya bağı) önce, bildirim_sinifla sonra.
CREATE TRIGGER bildirim_sinifla BEFORE INSERT ON bildirim FOR EACH ROW EXECUTE FUNCTION bildirim_sinifla();
