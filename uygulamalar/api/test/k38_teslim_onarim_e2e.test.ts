// Y-01 (K38): K37 ile teslim onayında takılı kalan dosyaların kendiliğinden düzelmesi. Uçtan uca kılavuz testi (hasar_kilavuzu_e2e.test.ts) aynı zincirle yürür; teslimde
// K37'nin bıraktığı durum kurulur (teslim belgesi kuyrukta yok; sonra onaysız teslim yalnız teslim kaydına yazılmış) ve zamanlanmış onarım (teslimOnayOnarimi) akışı
// onaylı teslimdeki gibi ilerletir: belgeler, kapanış, Fatura ve Tahsilat kartı, ödeme talimatı, Ödendi ve kendiliğinden kapanış. Ayrı veri tabanında çalışır.
process.env.K38_TESLIM = 'onarim';
await import('./hasar_kilavuzu_e2e.test.js');
delete process.env.K38_TESLIM;
