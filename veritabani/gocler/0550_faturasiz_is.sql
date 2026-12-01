-- YG-1482 (CEO 01.12.2026, A/B/C1): müşteri faturası doğmayan işte (garanti; müşteri faturası kesilmeden iptal/ret ile kapanan dosyada yapılmış iş veya alınmış
-- parça; müşteriye yansıtılmayan iadesiz parça) firma/tedarikçi faturasının tarihi teknik kabul (tedarikte teslim) tarihidir; kur o tarihten önceki iş gününün
-- TCMB EUR satış kurudur ve fatura düzenleme bildirimi (BLD-80/BLD-97) kendiliğinden gider. Her iş emri ve sipariş için bir kez.
ALTER TABLE is_emri ADD COLUMN teknik_kabul_zamani timestamptz;
UPDATE is_emri SET teknik_kabul_zamani = guncelleme_zamani WHERE teknik_kabul_sonucu IN ('Kabul', 'Koşullu Kabul') AND teknik_kabul_zamani IS NULL;
ALTER TABLE tedarik_siparisi ADD COLUMN musteriye_yansitilmaz boolean NOT NULL DEFAULT false, ADD COLUMN yansitmama_gerekcesi text, ADD COLUMN yansitmama_karar_ref text REFERENCES kullanici_hesabi (kimlik), ADD COLUMN yansitmama_zamani timestamptz;
CREATE TABLE faturasiz_is_bildirimi (
  kimlik bigserial PRIMARY KEY, kaynak_turu text NOT NULL CHECK (kaynak_turu IN ('İş Emri', 'Sipariş')), kaynak_ref uuid NOT NULL, dosya_ref uuid NOT NULL REFERENCES dosya (kimlik),
  neden text NOT NULL CHECK (neden IN ('Garanti', 'İptal', 'İadesiz Parça')), esas_tarih date NOT NULL, kur numeric(10,4) NOT NULL, kur_tarihi date NOT NULL, kur_kaynagi text NOT NULL,
  tutar_eur numeric(14,2) NOT NULL, zaman timestamptz NOT NULL DEFAULT now(), UNIQUE (kaynak_turu, kaynak_ref)
);
GRANT SELECT, INSERT ON faturasiz_is_bildirimi TO yatonet_uygulama;
GRANT USAGE ON SEQUENCE faturasiz_is_bildirimi_kimlik_seq TO yatonet_uygulama;
CREATE TRIGGER faturasiz_is_bildirimi_iz AFTER UPDATE OR DELETE ON faturasiz_is_bildirimi FOR EACH ROW EXECUTE FUNCTION kayit_iz();
-- C1: bireysel müşterinin TL ödemesi; ödenen TL, kullanılan kur ve 1,00 EUR karşılığına kadar müşteriden istenmeyen fark tahsilat kaydında tutulur.
ALTER TABLE tahsilat ADD COLUMN odenen_tl numeric(16,2), ADD COLUMN odeme_kuru numeric(10,4), ADD COLUMN odeme_kur_tarihi date, ADD COLUMN fark_eur numeric(14,2) NOT NULL DEFAULT 0 CHECK (fark_eur >= 0 AND fark_eur <= 1);
