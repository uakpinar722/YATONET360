-- YG-1092, YG-1099, YG-1100, YG-1101, YG-1226: Yapay Zekâ Öneri Kaydı (Alan Sözlüğü: yz_oneri_kaydi). Sağlayıcıdan gelen her öneri, maskelenmiş kaynak metniyle birlikte kaydedilir;
-- düzeltmeler ayrı tutulur; kabul veya ret, karar veren, zaman ve gerekçeyle yazılır. Dosyaya bağlı öneri, dosyanın saklama süresince tutulur ve dosyayla imha edilir.
CREATE TABLE yz_oneri_kaydi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), olusturma_zamani timestamptz NOT NULL DEFAULT now(), olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz, surum integer NOT NULL DEFAULT 1,
  bagli_tur text NOT NULL, bagli_kayit text NOT NULL, dosya_ref uuid REFERENCES dosya (kimlik),
  oneri_konusu text NOT NULL CHECK (length(trim(oneri_konusu)) > 0), oneri_icerigi text NOT NULL, kaynak_metni text NOT NULL DEFAULT '', saglayici text,
  duzeltilmis_icerik text,
  karar text CHECK (karar IN ('Kabul', 'Ret')), karar_veren_ref text REFERENCES kullanici_hesabi (kimlik), karar_zamani timestamptz, karar_gerekcesi text,
  imha_zamani timestamptz,
  CHECK (karar IS NULL OR (karar_veren_ref IS NOT NULL AND karar_zamani IS NOT NULL AND length(trim(coalesce(karar_gerekcesi, ''))) > 0))
);
CREATE INDEX yz_oneri_kaydi_dosya ON yz_oneri_kaydi (dosya_ref, olusturma_zamani);
CREATE INDEX yz_oneri_kaydi_bagli ON yz_oneri_kaydi (bagli_tur, bagli_kayit);
CREATE TABLE yz_oneri_duzeltme (
  kimlik bigserial PRIMARY KEY, oneri_ref uuid NOT NULL REFERENCES yz_oneri_kaydi (kimlik), onceki text NOT NULL, yeni text NOT NULL,
  yapan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), zaman timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX yz_oneri_duzeltme_oneri ON yz_oneri_duzeltme (oneri_ref, kimlik);
ALTER TABLE teknik_rapor ADD COLUMN yz_oneri_ref uuid REFERENCES yz_oneri_kaydi (kimlik);
GRANT SELECT, INSERT, UPDATE ON yz_oneri_kaydi, yz_oneri_duzeltme TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE yz_oneri_duzeltme_kimlik_seq TO yatonet_uygulama;
CREATE TRIGGER yz_oneri_kaydi_iz AFTER UPDATE OR DELETE ON yz_oneri_kaydi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
