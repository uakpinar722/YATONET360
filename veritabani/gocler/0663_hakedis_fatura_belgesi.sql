-- DNT-23 (EKSD-10, CEO 22.12.2026; DNT-22b): Fatura Düzenleme Bildirimi çoğunlukla hakedişten sonra (teknik kabulde veya müşteri faturasında) gelir.
-- Firma, gönderdiği hakedişin fatura bilgisini portalden sonradan girer (POST /firma-portal/hakedis/:id/fatura): fatura no, bildirimdeki tarih ve
-- varsa fatura PDF'i. PDF iş emrine "Firma Faturası" türüyle yüklenir; hakediş bu belgeye bağlanır. Fatura iadesinde (YG-420) bağ da kaldırılır.
ALTER TABLE hakedis ADD COLUMN IF NOT EXISTS firma_fatura_belge_ref uuid REFERENCES belge (kimlik);

-- Göç sözleşmesi (YG-1123): uygulandığını gösteren kalıcı işaret; geri dönüşte kaldırılır.
COMMENT ON COLUMN hakedis.firma_fatura_belge_ref IS 'DNT-23 (0663): firmanın portalden yüklediği fatura PDF''i (iş emrine bağlı belge); fatura iadesinde boşaltılır.';
