-- CEO 14.12.2026: CRM paydaş türlerine Sigorta Eksperi ve Yat Yetkilisi eklenir.
ALTER TABLE paydas_kaydi DROP CONSTRAINT paydas_kaydi_tur_check;
ALTER TABLE paydas_kaydi ADD CONSTRAINT paydas_kaydi_tur_check CHECK (tur IN ('Sigorta Şirketi', 'Sigorta Brokeri', 'Sigorta Acentesi', 'Sigorta Eksperi', 'Kurumsal Müşteri', 'Yat Sahibi', 'Yat Yetkilisi', 'Yat Brokeri'));
