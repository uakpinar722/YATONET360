-- DNT-52: aynı sağlayıcının aynı fatura numarası (reddedilmedikçe) bir kez kaydedilir; eşzamanlı kayıtta da tekrar oluşmaz.
CREATE UNIQUE INDEX kurtarma_saglayici_faturasi_tek ON kurtarma_saglayici_faturasi (saglayici_ref, fatura_no) WHERE durum <> 'Reddedildi';
