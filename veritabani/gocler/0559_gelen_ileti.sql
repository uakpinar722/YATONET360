-- YG-012, YG-260, YG-566, YG-567, YG-1332, YG-1508: kurumsal WhatsApp hattından gelen iletiler YATONET 360 gelen kutusuna düşer.
-- Alınma zamanı (sağlayıcı) ile dosyaya aktarım zamanı ayrı tutulur; aktarım son zamanı öncelikten hesaplanır.
CREATE TABLE gelen_ileti (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kanal text NOT NULL DEFAULT 'WhatsApp' CHECK (kanal IN ('WhatsApp')),
  saglayici_kimligi text NOT NULL,
  gonderen text NOT NULL,
  gonderen_turu text NOT NULL CHECK (gonderen_turu IN ('Dosya Tarafı', 'Personel', 'Kayıtlı Taraf', 'Kayıtsız')),
  kullanici_ref text REFERENCES kullanici_hesabi (kimlik),
  icerik_turu text NOT NULL CHECK (icerik_turu IN ('Metin', 'Fotoğraf', 'Video', 'Ses', 'Konum', 'Belge', 'Diğer')),
  metin text,
  medya_kimligi text,
  medya_adi text,
  konum text,
  alinma_zamani timestamptz NOT NULL,
  kayit_zamani timestamptz NOT NULL DEFAULT now(),
  oncelik text NOT NULL DEFAULT 'Normal' CHECK (oncelik IN ('Kritik', 'Yüksek', 'Normal', 'Planlı')),
  kritik_sozcuk text,
  onerilen_dosyalar uuid[] NOT NULL DEFAULT '{}',
  aktarim_son_zamani timestamptz NOT NULL,
  durum text NOT NULL DEFAULT 'Bekliyor' CHECK (durum IN ('Bekliyor', 'Dosya Sorusu', 'Dosyaya Aktarıldı', 'Gelen Talep')),
  dosya_ref uuid REFERENCES dosya (kimlik),
  aktarim_zamani timestamptz,
  aktaran_ref text REFERENCES kullanici_hesabi (kimlik),
  gelen_talep_ref uuid REFERENCES gelen_talep (kimlik),
  otomatik_yanit text,
  uyari_zamani timestamptz,
  UNIQUE (kanal, saglayici_kimligi)
);
CREATE INDEX gelen_ileti_bekleyen ON gelen_ileti (durum, aktarim_son_zamani) WHERE durum IN ('Bekliyor', 'Dosya Sorusu');
CREATE INDEX gelen_ileti_dosya ON gelen_ileti (dosya_ref);
CREATE INDEX gelen_ileti_gonderen ON gelen_ileti (gonderen, alinma_zamani);
CREATE TRIGGER gelen_ileti_iz AFTER UPDATE OR DELETE ON gelen_ileti FOR EACH ROW EXECUTE FUNCTION kayit_iz();

-- YG-489: akıllı bağlantı; alıcıya özel jeton, açıldığı cihaz türü kullanıcıya yazılır.
CREATE TABLE akilli_baglanti (
  jeton text PRIMARY KEY,
  kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturan_ref text REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  son_acilis_zamani timestamptz,
  son_cihaz text CHECK (son_cihaz IN ('iOS', 'Android', 'Bilgisayar'))
);
ALTER TABLE kullanici_hesabi ADD COLUMN cihaz_turu text CHECK (cihaz_turu IN ('iOS', 'Android', 'Bilgisayar')), ADD COLUMN cihaz_turu_zamani timestamptz;
CREATE TRIGGER akilli_baglanti_iz AFTER UPDATE OR DELETE ON akilli_baglanti FOR EACH ROW EXECUTE FUNCTION kayit_iz();
