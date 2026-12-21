-- YG-2086 KLN-2 (CEO 21.12.2026): FR-OPS-013 sonuç tutanağının yat sahibi nüshası "Operasyon Sonuç Bilgilendirmesi" (yat sahibi sözleşmesi Ek-2).
-- KLN2-S5: iki nüsha aynı KS numarasını taşır; numara onayda bir kez alınır. KLN2-S2: "Ek Hizmet / Ek Süre Kaydı" onayda Dosya Sorumlusunca
-- doldurulur (tutarsız). KLN2-S6: yaralanmada yat sahibi nüshasına yalnız olayın varlığı ve resmî bildirim başvurusu yazılır.
ALTER TABLE kurtarma_sonuc ADD COLUMN belge_no text, ADD COLUMN ek_hizmet_kaydi text, ADD COLUMN yaralanma_bildirimi text;
ALTER TABLE belge_uretim DROP CONSTRAINT belge_uretim_tur_check;
ALTER TABLE belge_uretim ADD CONSTRAINT belge_uretim_tur_check CHECK (tur IN ('Fiyat Teklifi', 'Teknik Rapor', 'Onay Belgesi', 'Proforma', 'Ödeme Talebi', 'İş Emri', 'Teslim Tutanağı', 'Ödeme Sorumluluğu', 'Uyuşmazlık Paketi', 'Mutabakat Raporu', 'Kurtarma Sözleşmesi', 'Ön Bilgilendirme Formu', 'Yöntem Bilgi Nüshası', 'Nihai Kapanış Özeti', 'Ön Değerlendirme Raporu', 'Kurtarma Sonuç Tutanağı', 'Hasar İhbar ve İlk Kayıt', 'Sigorta Onay Belgesi', 'Garanti Belgesi', 'Değişiklik Kaydı', 'Tedarik Siparişi', 'İhbar Alındı', 'Garanti Şikâyet Yanıtı', 'Operasyon Sonuç Bilgilendirmesi'));
