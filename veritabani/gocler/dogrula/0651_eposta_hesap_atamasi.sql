SELECT to_regclass('eposta_hesap_atamasi') IS NOT NULL AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'eposta_hesap_atamasi_iz') AND (SELECT count(*) FROM durum_sozlugu WHERE kayit_turu = 'eposta_hesap_atamasi') = 2 AS tamam,
  'YG-3045: e-posta hesap–kişi atama geçmişi' AS ad;
