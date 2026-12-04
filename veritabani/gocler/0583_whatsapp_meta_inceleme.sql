-- YG-571: iç onaylı WhatsApp şablonu Meta'ya (WhatsApp Business Yönetim API) gönderilir; Meta inceleme sonucu izlenir. Gövde onaylı BLD metninden üretilir.
ALTER TABLE whatsapp_sablonu ADD COLUMN govde text, ADD COLUMN meta_inceleme text CHECK (meta_inceleme IN ('Gönderilmedi', 'Meta İncelemesinde', 'Meta Onayladı', 'Meta Reddetti')),
  ADD COLUMN meta_kimligi text, ADD COLUMN meta_red_nedeni text, ADD COLUMN meta_gonderim_zamani timestamptz;
