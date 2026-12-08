-- YG-961 (GÖS-1, CEO 08.12.2026): kayıtlardan ölçülemeyen göstergeler için eksik kayıt noktaları.
-- Sürüm kabul zamanlılığı: yayın setinin planlanan üretim tarihi.
ALTER TABLE yayin_seti ADD COLUMN planlanan_tarih date;
-- İç denetim: taslak raporun sunulduğu an; bulguda koşul, ölçüt, neden, etki ve kapanış hedef tarihi (FR-UYG-005).
ALTER TABLE ic_denetim ADD COLUMN rapor_zamani timestamptz;
ALTER TABLE ic_denetim_bulgu ADD COLUMN kosul text, ADD COLUMN olcut text, ADD COLUMN neden text, ADD COLUMN etki text, ADD COLUMN hedef_tarih date;
-- Ücret ödeme zamanlılığı ve masraf ödeme günü: ödeme takviminde maaş ve masraf satırı (ödendiği an kayda geçer).
ALTER TABLE odeme_takvimi_kalemi DROP CONSTRAINT odeme_takvimi_kalemi_tur_check, ADD CONSTRAINT odeme_takvimi_kalemi_tur_check CHECK (tur IN ('Vergi', 'SGK', 'Maaş', 'Masraf', 'Diğer'));
-- Yazışma aktarım süresi: CEO'ya gelen yazışmanın geliş zamanı ve YATONET 360 kaydına aktarılması (CEO Asistanı).
CREATE TABLE ceo_yazisma (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gelis_zamani timestamptz NOT NULL,
  kanal text NOT NULL CHECK (kanal IN ('E-posta', 'Posta', 'Elden', 'Telefon', 'Diğer')),
  gonderen text NOT NULL,
  konu text NOT NULL,
  dosya_ref uuid REFERENCES dosya (kimlik),
  belge_ref uuid REFERENCES belge (kimlik),
  kaydeden_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  kayit_zamani timestamptz NOT NULL DEFAULT now(),
  CHECK (gelis_zamani <= kayit_zamani + interval '1 minute')
);
CREATE TRIGGER ceo_yazisma_iz AFTER UPDATE OR DELETE ON ceo_yazisma FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON ceo_yazisma TO yatonet_uygulama;
