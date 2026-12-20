SELECT to_regclass('brans_yetkinlik_onerisi') IS NOT NULL AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'brans_yetkinlik_onerisi_iz') AS tamam,
  'EKS9-T6: branş yetkinliği önerisi' AS ad;
