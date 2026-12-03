SELECT count(*) = 5 AS tamam, 'gönderim teslim sütunları' AS ad FROM information_schema.columns WHERE table_name = 'gonderim' AND column_name IN ('saglayici_kimligi', 'teslim_durumu', 'teslim_zamani', 'okunma_zamani', 'teslim_hatasi');
SELECT count(*) = 4 AS tamam, 'whatsapp şablon durumları' AS ad FROM durum_sozlugu WHERE kayit_turu = 'whatsapp_sablonu';
SELECT count(*) = 1 AS tamam, 'numara doğrulama tetikleyicisi' AS ad FROM pg_trigger WHERE tgname = 'dosya_tarafi_numara_dogrulama';
SELECT count(*) = 2 AS tamam, 'ses kaydı durdurma sütunları' AS ad FROM information_schema.columns WHERE table_name = 'gorusme_ses_kaydi' AND column_name IN ('kayit_durdurma_zamani', 'durduran_ref');
