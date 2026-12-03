SELECT count(*) = 6 AS tamam, 'kurumsal e-posta kutuları' AS ad FROM eposta_kutusu;
SELECT count(*) = 4 AS tamam, 'gelen e-posta durumları sözlükte' AS ad FROM durum_sozlugu WHERE kayit_turu = 'gelen_eposta';
SELECT has_table_privilege('yatonet_uygulama', 'gelen_eposta', 'INSERT') AND NOT has_table_privilege('yatonet_uygulama', 'gelen_eposta', 'DELETE') AS tamam, 'gelen e-posta yetkileri' AS ad;
