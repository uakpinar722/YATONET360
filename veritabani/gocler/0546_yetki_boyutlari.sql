-- YG-991: yetki işlem, kayıt/dosya, veri alanı, durum/koşul ve süre/konum boyutlarıyla tanımlanır. Her izin bir hak türüne bağlıdır (görme, oluşturma,
-- düzenleme, teknik kontrol, mali kontrol, onay, paylaşma, kapatma); görüntüleme ve değiştirme ayrı izindir. Rol izni konum (bölge), dosya durumu ve
-- bitiş tarihiyle sınırlanabilir; sınır boşsa tüm bölge ve durumlarda geçerlidir. Unvan veya kademe tek başına izin vermez: izin yalnız rol_izni kaydından doğar.
CREATE TABLE izin_tanimi (
  izin text PRIMARY KEY, hak_turu text NOT NULL CHECK (hak_turu IN ('Görme', 'Oluşturma', 'Düzenleme', 'Teknik Kontrol', 'Mali Kontrol', 'Onay', 'Paylaşma', 'Kapatma')),
  nesne text NOT NULL, aciklama text NOT NULL, zaman timestamptz NOT NULL DEFAULT now()
);
INSERT INTO izin_tanimi (izin, hak_turu, nesne, aciklama) VALUES
  ('denetim_izi.goruntule', 'Görme', 'İşlem İzi', 'İşlem izini görüntüleme'),
  ('rol_katalogu.goruntule', 'Görme', 'Rol Kataloğu', 'Rol kataloğunu görüntüleme'),
  ('rol_katalogu.duzenle', 'Düzenleme', 'Rol Kataloğu', 'Rol tanımını değiştirme'),
  ('dosya.tum', 'Görme', 'Dosya', 'Ekibinde olmadığı dosyaları görüntüleme'),
  ('dosya.statu', 'Düzenleme', 'Dosya', 'Dosya aşamasını değiştirme'),
  ('dosya.ata.operasyon', 'Düzenleme', 'Dosya', 'Operasyon ataması, alt dosya, birleştirme ve beklemede kararı'),
  ('dosya.ata.teknik', 'Teknik Kontrol', 'Dosya', 'Teknik atama ve işe başlatma'),
  ('dosya.ata.kalite', 'Teknik Kontrol', 'Dosya', 'Kalite ataması'),
  ('dosya.ata.tedarik', 'Düzenleme', 'Dosya', 'Tedarik ataması'),
  ('erisim.uygula', 'Onay', 'Erişim Talebi', 'Onaylı erişim talebini uygulama'),
  ('firma.kayit', 'Oluşturma', 'Firma Sicili', 'Firma kaydı açma ve güncelleme'),
  ('firma.onay', 'Onay', 'Firma Sicili', 'Firma statü kararı'),
  ('hesap_kurtarma.ac', 'Oluşturma', 'Hesap Kurtarma', 'Hesap kurtarma talebi açma'),
  ('ihbar.kaydet', 'Oluşturma', 'İhbar', 'İhbar ve acil çağrı kaydı'),
  ('nobet.hazirla', 'Oluşturma', 'Nöbet Çizelgesi', 'Nöbet çizelgesi hazırlama'),
  ('yat.duzelt', 'Düzenleme', 'Yat', 'Yat kaydını düzeltme');
GRANT SELECT ON izin_tanimi TO yatonet_uygulama;
CREATE TRIGGER izin_tanimi_iz AFTER UPDATE OR DELETE ON izin_tanimi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
ALTER TABLE rol_izni ADD COLUMN bolgeler text[] NOT NULL DEFAULT '{}', ADD COLUMN dosya_durumlari text[] NOT NULL DEFAULT '{}', ADD COLUMN gecerlilik_bitis date;
-- Tanımsız izin rol_izni kaydına yazılamaz (her izin bir hak türüne bağlı olmalıdır).
ALTER TABLE rol_izni ADD CONSTRAINT rol_izni_tanimli FOREIGN KEY (izin) REFERENCES izin_tanimi (izin) NOT VALID;
