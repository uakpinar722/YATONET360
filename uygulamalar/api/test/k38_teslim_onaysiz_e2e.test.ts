// Y-01 (K38): teslim akışının istisna yolu. Sigortalı hasar dosyası kılavuzunun uçtan uca testi (hasar_kilavuzu_e2e.test.ts) aynı zincirle yürür; yalnız teslimde yat sahibi
// onay vermez, Dosya Sorumlusu tek hatırlatmadan sonra "Onaysız Teslimi Kaydet" der. Teknik kabul → onaysız teslim → kapanış → Fatura ve Tahsilat kartı → ödeme talimatı →
// Ödendi → dosyanın kendiliğinden kapanması, onaylı teslimdeki gibi geçmelidir. Ayrı veri tabanında çalışır.
process.env.K38_TESLIM = 'onaysiz';
await import('./hasar_kilavuzu_e2e.test.js');
delete process.env.K38_TESLIM;
