SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'lgm_banka_hesabi_iz') AS tamam, 'LGM banka hesabı değişiklik izi' AS ad;
