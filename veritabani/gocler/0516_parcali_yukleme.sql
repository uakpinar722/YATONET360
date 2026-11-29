-- YG-496: kesilen yükleme kaldığı yerden sürer. Büyük dosya parça parça alınır; sunucu alınan bayt sayısını tutar, istemci oradan devam eder.
-- Tamamlanan parçalı dosya mevcut belge yükleme denetimlerinden (tür, boyut, içerik, virüs) geçerek belgeye dönüşür. Yarım kalan yükleme 24 saat sonra silinir.
CREATE TABLE parcali_yukleme (
  kimlik uuid PRIMARY KEY DEFAULT gen_random_uuid(), kullanici_ref text NOT NULL REFERENCES kullanici_hesabi (kimlik), dosya_adi text NOT NULL,
  toplam_bayt bigint NOT NULL CHECK (toplam_bayt > 0), alinan_bayt bigint NOT NULL DEFAULT 0 CHECK (alinan_bayt >= 0 AND alinan_bayt <= toplam_bayt),
  olusturma_zamani timestamptz NOT NULL DEFAULT now(), son_parca_zamani timestamptz, tamamlanma_zamani timestamptz
);
CREATE INDEX parcali_yukleme_acik ON parcali_yukleme (olusturma_zamani) WHERE tamamlanma_zamani IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON parcali_yukleme TO yatonet_uygulama;
INSERT INTO degisiklik_izi_disi (tablo, neden) VALUES ('parcali_yukleme', 'Geçici aktarım durumu; belge sürümü ve yükleme izi belge tarafında tutulur');
