-- 0626 geri dönüş: bu türlerde kayıt kalmamalıdır.
ALTER TABLE paydas_kaydi DROP CONSTRAINT paydas_kaydi_tur_check;
ALTER TABLE paydas_kaydi ADD CONSTRAINT paydas_kaydi_tur_check CHECK (tur IN ('Sigorta Şirketi', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Kurumsal Müşteri', 'Yat Sahibi', 'Yat Brokeri'));
