SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'kurumsal_kurum' AND column_name = 'e_imza_sarti') AS tamam, 'kurumsal kurumda e-imza şartı' AS ad;
