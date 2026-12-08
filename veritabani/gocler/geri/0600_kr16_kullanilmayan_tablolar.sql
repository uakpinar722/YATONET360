-- 0600 geri dönüş: KR-16 tabloları 0555 tanımıyla yeniden kurulur.
CREATE TABLE aday_basvurusu (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_soyad text NOT NULL,
  iletisim text NOT NULL,
  pozisyon text NOT NULL,
  basvuru_tarihi date NOT NULL,
  ozgecmis_ref uuid REFERENCES belge (kimlik),
  aydinlatma_kaydi_ref uuid NOT NULL REFERENCES aydinlatma_kaydi (kimlik),
  sonuc text NOT NULL,
  sonuc_tarihi date,
  personel_ref text,
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz
);
CREATE TRIGGER aday_basvurusu_iz AFTER UPDATE OR DELETE ON aday_basvurusu FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE butce_satiri (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  dosya_butcesi_ref uuid NOT NULL REFERENCES dosya_butcesi (kimlik),
  satir_turu text NOT NULL,
  is_paketi_kodu text,
  kaynak_sinifi text,
  sorumlu_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  baslangic_tutari numeric(16,2) NOT NULL,
  guncel_tutar numeric(16,2) NOT NULL,
  gerceklesen numeric(16,2) NOT NULL,
  acik_taahhut numeric(16,2) NOT NULL,
  degisiklik_statusu text,
  sapma_nedeni text,
  duzeltici_eylem text
);
CREATE TRIGGER butce_satiri_iz AFTER UPDATE OR DELETE ON butce_satiri FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE erken_uyari (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  uyari_alani text NOT NULL,
  tetikleyici text NOT NULL,
  ilgili_kayit_ref text NOT NULL,
  olculen_deger numeric(14,3) NOT NULL,
  esik_degeri numeric(14,3) NOT NULL,
  uyari_zamani timestamptz NOT NULL,
  sorumlu_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  ilk_eylem text NOT NULL,
  kok_neden text,
  duzeltici_eylem_turu text,
  hedef_tarih date,
  kapanis_sonucu text,
  kapandi boolean NOT NULL
);
CREATE TRIGGER erken_uyari_iz AFTER UPDATE OR DELETE ON erken_uyari FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE iliskili_taraf (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  kurulus_ref uuid NOT NULL REFERENCES kurulus (kimlik),
  iliski_turu text NOT NULL,
  iliskili_kurulus_ref uuid REFERENCES kurulus (kimlik),
  iliski_aciklamasi text NOT NULL,
  karar_etkisi text NOT NULL,
  alt_yuklenici_onayi boolean,
  beyan_tarihi date NOT NULL
);
CREATE TRIGGER iliskili_taraf_iz AFTER UPDATE OR DELETE ON iliskili_taraf FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE musteri_kredi_profili (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  musteri_ref uuid NOT NULL REFERENCES taraf (kimlik),
  musteri_turu text NOT NULL,
  kredi_limiti_eur numeric(16,2),
  acik_alacak_eur numeric(16,2) NOT NULL,
  limit_kullanim_orani numeric(7,2),
  limit_asim_onaylayan_ref text REFERENCES kullanici_hesabi (kimlik),
  teslim_blokaji boolean,
  vade_kosulu text NOT NULL,
  fatura_bicim_gereksinimi text,
  sozlesmesel_faiz boolean,
  cerceve_sozlesme_ref uuid REFERENCES sozlesme_kaydi (kimlik)
);
CREATE TRIGGER musteri_kredi_profili_iz AFTER UPDATE OR DELETE ON musteri_kredi_profili FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE tedarikci_kategori_onayi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  kurulus_ref uuid NOT NULL REFERENCES kurulus (kimlik),
  kategori text NOT NULL,
  kritik_kategori boolean NOT NULL,
  tedarik_kanali text NOT NULL,
  kayit_asamasi text NOT NULL,
  ag_statusu text,
  teslim_suresi interval,
  onay_tarihi date
);
CREATE TRIGGER tedarikci_kategori_onayi_iz AFTER UPDATE OR DELETE ON tedarikci_kategori_onayi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE musteri_faturasi_kalemi (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  musteri_faturasi_ref uuid NOT NULL REFERENCES musteri_faturasi (kimlik),
  teklif_kalemi_ref uuid REFERENCES fiyat_teklifi_kalemi (kimlik),
  aciklama text NOT NULL,
  isin_niteligi text,
  bedel_turu text,
  miktar numeric(14,3) NOT NULL,
  birim_fiyat_eur numeric(16,2) NOT NULL,
  tutar_eur numeric(16,2) NOT NULL
);
CREATE TRIGGER musteri_faturasi_kalemi_iz AFTER UPDATE OR DELETE ON musteri_faturasi_kalemi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
CREATE TABLE muadil_ilan (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(),
  olusturan text NOT NULL REFERENCES kullanici_hesabi (kimlik),
  guncelleme_zamani timestamptz,
  yat_ref uuid NOT NULL REFERENCES yat (kimlik),
  kaynak text NOT NULL,
  ilan_baglantisi text NOT NULL,
  ekran_goruntusu_ref uuid NOT NULL REFERENCES belge (kimlik),
  marka text NOT NULL,
  model text NOT NULL,
  yil integer NOT NULL,
  boy_m numeric(14,3) NOT NULL,
  ilan_fiyati numeric(16,2) NOT NULL,
  ilan_fiyati_eur numeric(16,2),
  kademe integer,
  hesaba_dahil boolean,
  haric_gerekcesi text,
  bulunma_zamani timestamptz
);
CREATE TRIGGER muadil_ilan_iz AFTER UPDATE OR DELETE ON muadil_ilan FOR EACH ROW EXECUTE FUNCTION kayit_iz();
GRANT SELECT, INSERT, UPDATE ON aday_basvurusu, butce_satiri, erken_uyari, iliskili_taraf, musteri_kredi_profili, tedarikci_kategori_onayi, musteri_faturasi_kalemi, muadil_ilan TO yatonet_uygulama;
