-- YG-1318, YG-1320, YG-884, YG-1321: muhasebe programına proforma ve bordro aktarımı; muhasebe programından veya e-fatura entegratöründen gelen fatura bilgisi
-- (no, tarih, ETTN, PDF) Ticari Sorumlunun onayına hazır bekler. YG-903, YG-1323: ödeme bağlantısı (sanal POS, 3D Secure); kart verisi tutulmaz.
-- YG-1307: banka bağlantısından gelen ekstre. YG-499, YG-1200: kurumsal cihazın MDM kimliği ve komutları.
CREATE TABLE muhasebe_aktarimi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tur text NOT NULL CHECK (tur IN ('Proforma', 'Bordro')),
  nesne text NOT NULL,
  sonuc text NOT NULL CHECK (sonuc IN ('Gönderildi', 'Hata', 'Bağlantı Tanımsız')),
  hata text,
  aktaran_ref text REFERENCES kullanici_hesabi (kimlik),
  zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE muhasebe_gelen_fatura (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fatura_ref uuid NOT NULL REFERENCES musteri_faturasi (kimlik),
  kaynak text NOT NULL CHECK (kaynak IN ('Muhasebe Programı', 'e-Fatura Entegratörü')),
  fatura_no text NOT NULL,
  fatura_tarihi date NOT NULL,
  ettn text,
  belge_ref uuid REFERENCES belge (kimlik),
  gelis_zamani timestamptz NOT NULL DEFAULT now(),
  islenme_zamani timestamptz
);
CREATE UNIQUE INDEX muhasebe_gelen_fatura_bekleyen ON muhasebe_gelen_fatura (fatura_ref) WHERE islenme_zamani IS NULL;
CREATE TABLE odeme_baglantisi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fatura_ref uuid REFERENCES musteri_faturasi (kimlik),
  odeme_talebi_ref uuid REFERENCES odeme_talebi (kimlik),
  dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  tutar_eur numeric(14,2) NOT NULL CHECK (tutar_eur > 0 AND tutar_eur <= 20000),
  alici text NOT NULL,
  baglanti text,
  durum text NOT NULL DEFAULT 'Oluşturuldu' CHECK (durum IN ('Oluşturuldu', 'Ödendi', 'Başarısız', 'Tahsilata İşlendi')),
  odenen_eur numeric(14,2),
  komisyon_eur numeric(14,2) CHECK (komisyon_eur >= 0),
  islem_no text,
  olusturan_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  sonuc_zamani timestamptz,
  CHECK ((fatura_ref IS NULL) <> (odeme_talebi_ref IS NULL))
);
ALTER TABLE tahsilat ADD COLUMN kart_komisyonu_eur numeric(14,2) CHECK (kart_komisyonu_eur >= 0), ADD COLUMN odeme_baglantisi_ref uuid REFERENCES odeme_baglantisi (kimlik);
ALTER TABLE banka_ekstresi ALTER COLUMN yukleyen_ref DROP NOT NULL, ADD COLUMN kaynak text NOT NULL DEFAULT 'Dosya' CHECK (kaynak IN ('Dosya', 'Banka Bağlantısı')),
  ADD CONSTRAINT banka_ekstresi_yukleyen CHECK (kaynak = 'Banka Bağlantısı' OR yukleyen_ref IS NOT NULL);
-- YG-499, YG-1200: kurumsal cihazın zimmeti varlık kaydındadır (LGM-VR); MDM'deki cihaz kimliği varlığa yazılır, uzaktan kilitleme/silme komutları kaydedilir.
ALTER TABLE varlik ADD COLUMN mdm_kimligi text;
CREATE TABLE varlik_mdm_komutu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  varlik_ref uuid NOT NULL REFERENCES varlik (kimlik),
  komut text NOT NULL CHECK (komut IN ('Kilitle', 'Sil')),
  gerekce text NOT NULL,
  sonuc text NOT NULL CHECK (sonuc IN ('Gönderildi', 'Hata')),
  hata text,
  veren_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  zaman timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER muhasebe_aktarimi_iz AFTER UPDATE OR DELETE ON muhasebe_aktarimi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER muhasebe_gelen_fatura_iz AFTER UPDATE OR DELETE ON muhasebe_gelen_fatura FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER odeme_baglantisi_iz AFTER UPDATE OR DELETE ON odeme_baglantisi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TRIGGER varlik_mdm_komutu_iz AFTER UPDATE OR DELETE ON varlik_mdm_komutu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT ON muhasebe_aktarimi, varlik_mdm_komutu TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE ON odeme_baglantisi TO yatonet_uygulama;
GRANT SELECT, INSERT, UPDATE, DELETE ON muhasebe_gelen_fatura TO yatonet_uygulama;
INSERT INTO durum_sozlugu (kayit_turu, durum, is_anlami, giris_kosulu, cikis_kosulu, yetkili_rol, izinli_gecisler, zorunlu_aciklama, sure_durur, otomatik_bildirim, musteri_adi)
SELECT 'odeme_baglantisi', d.durum, coalesce((SELECT x.is_anlami FROM durum_sozlugu x WHERE x.durum = d.durum ORDER BY x.kayit_turu LIMIT 1), d.anlam), d.giris, d.cikis, d.rol, d.gecis, false, false, NULL, NULL
FROM (VALUES ('Oluşturuldu', 'Ödeme bağlantısı ödeme kuruluşunda oluşturuldu; müşterinin ödemesi bekleniyor.', 'Ticari Sorumlu bağlantıyı oluşturunca', 'Ödeme kuruluşu sonucu bildirince Ödendi veya Başarısız', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', ARRAY['Ödendi', 'Başarısız']::text[]),
             ('Ödendi', 'Müşteri 3D Secure doğrulamasıyla ödedi; tahsilat kaydı bekleniyor.', 'Ödeme kuruluşu başarılı sonucu bildirince', 'Ticari Sorumlu tahsilatı kaydedince Tahsilata İşlendi', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', ARRAY['Tahsilata İşlendi']::text[]),
             ('Başarısız', 'Ödeme alınamadı veya bağlantı oluşturulamadı.', 'Ödeme kuruluşu başarısız sonucu bildirince', 'Son durum; yeni bağlantı ayrı kayıttır', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', '{}'::text[]),
             ('Tahsilata İşlendi', 'Bağlantıyla alınan ödeme tahsilat olarak kaydedildi.', 'Ticari Sorumlu tahsilatı kaydedince', 'Son durum', 'Muhasebe ve Finans Sorumlusu (Ticari Sorumlu)', '{}'::text[])) d(durum, anlam, giris, cikis, rol, gecis);
