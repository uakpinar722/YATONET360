-- DNT-192 (CEO 22.12.2026 denetim): gönderim tablosu silinmeden büyüdüğü için "tümünü okundu" işlemi (kullanici_ref) dizinle okunur.
-- DNT-184: kuyruk sırası Kritik önce, sonra plan zamanıdır; bekleyen iletilerin kısmi dizini bu sırayla kurulur.
-- DNT-181, DNT-192: vefat iptali dosya_ref dizinini (gonderim_dosya, 0412) kullanır; ek dizin gerekmez.
CREATE INDEX IF NOT EXISTS gonderim_kullanici ON gonderim (kullanici_ref) WHERE kullanici_ref IS NOT NULL;
DROP INDEX IF EXISTS gonderim_kuyruk;
CREATE INDEX IF NOT EXISTS gonderim_kuyruk_oncelik ON gonderim ((oncelik <> 'Kritik'), plan_zamani) WHERE durum = 'Bekliyor';
