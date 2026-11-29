-- YG-208: kurumsal müşterinin Ek-2'sinde güvenli elektronik imza özel hükmü varsa onaylı tekliften kurulan sözleşme imzalı nüsha yüklenene kadar taslakta kalır.
ALTER TABLE kurumsal_kurum ADD COLUMN e_imza_sarti boolean NOT NULL DEFAULT false;
