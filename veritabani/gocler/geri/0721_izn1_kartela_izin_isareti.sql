-- 0721 geri dönüş: işareti kaldırılan kalemler goc_0721_izin'deki önceki değere döner; saklama tablosu kaldırılır.
UPDATE kartela_kalemi k SET izin_gerektirir = g.izin_gerektirir FROM goc_0721_izin g WHERE g.kod = k.kod AND g.surum = k.surum::text;
DROP TABLE IF EXISTS goc_0721_izin;
