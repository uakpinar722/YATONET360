-- 0652 geri dönüş.
DELETE FROM belge_uretim WHERE tur = 'Operasyon Sonuç Bilgilendirmesi';
ALTER TABLE belge_uretim DROP CONSTRAINT belge_uretim_tur_check;
ALTER TABLE belge_uretim ADD CONSTRAINT belge_uretim_tur_check CHECK (tur IN ('Fiyat Teklifi', 'Teknik Rapor', 'Onay Belgesi', 'Proforma', 'Ödeme Talebi', 'İş Emri', 'Teslim Tutanağı', 'Ödeme Sorumluluğu', 'Uyuşmazlık Paketi', 'Mutabakat Raporu', 'Kurtarma Sözleşmesi', 'Ön Bilgilendirme Formu', 'Yöntem Bilgi Nüshası', 'Nihai Kapanış Özeti', 'Ön Değerlendirme Raporu', 'Kurtarma Sonuç Tutanağı', 'Hasar İhbar ve İlk Kayıt', 'Sigorta Onay Belgesi', 'Garanti Belgesi', 'Değişiklik Kaydı', 'Tedarik Siparişi', 'İhbar Alındı', 'Garanti Şikâyet Yanıtı'));
ALTER TABLE kurtarma_sonuc DROP COLUMN IF EXISTS belge_no, DROP COLUMN IF EXISTS ek_hizmet_kaydi, DROP COLUMN IF EXISTS yaralanma_bildirimi;
