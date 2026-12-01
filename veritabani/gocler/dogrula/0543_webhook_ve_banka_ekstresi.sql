SELECT to_regclass('entegrasyon_olayi') IS NOT NULL AND to_regclass('banka_hareketi') IS NOT NULL AS tamam, 'webhook ve banka tabloları' AS ad;
SELECT count(*) = 4 AS tamam, 'değişiklik izi tetikleyicileri' AS ad FROM pg_trigger WHERE tgname IN ('entegrasyon_olayi_iz', 'entegrasyon_olayi_reddi_iz', 'banka_ekstresi_iz', 'banka_hareketi_iz');
SELECT count(*) = 5 AS tamam, 'banka hareketi durum sözlüğü' AS ad FROM durum_sozlugu WHERE kayit_turu = 'banka_hareketi';
