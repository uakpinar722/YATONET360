-- 0656 geri dönüş: eski kuyruk dizini yeniden kurulur.
DROP INDEX IF EXISTS gonderim_kullanici;
DROP INDEX IF EXISTS gonderim_kuyruk_oncelik;
CREATE INDEX IF NOT EXISTS gonderim_kuyruk ON gonderim (plan_zamani) WHERE durum = 'Bekliyor';
