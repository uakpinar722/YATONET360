import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI, KURAL } from '../src/ayarlar.js';
import { HATIRLA_COOKIE } from '../src/kimlik.js';
import { hatirlananCihazAc, hesapGuvenlikSifirla } from '../src/kimlik_arayuz.js';
import { ozet, suankiAdim, totpKodu } from '../src/kripto.js';
import { ortamKur, PAROLA, type Ortam } from './yardimci.js';

// BH-1 (CEO 14.12.2026): "Bu cihazı 30 gün hatırla". Hatırlanan cihazda yalnız parola sorulur; ayrıcalıklı hesapta uygulanmaz;
// parola değişince, hesap kurtarılınca ve kullanıcı unutturunca iptal edilir.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_bh1', { ds: 'Dosya Sorumlusu', ds2: 'Dosya Sorumlusu', bt: 'Bilgi Teknolojileri Müdürü' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
const H = { 'x-yatonet': '1' }; const D = '@deneme.yatonet.local';
const cerez = (r: any, ad: string) => r.cookies.find((c: any) => c.name === ad)?.value as string | undefined;
const giris = (k: string, hc?: string, parola = PAROLA) => o.s.inject({ method: 'POST', url: '/api/kimlik/giris', headers: H, cookies: hc ? { [HATIRLA_COOKIE]: hc } : {}, payload: { kimlik: k + D, parola } });
/** Parolayla girer, doğrulama uygulamasını kurar ve "hatırla" ile kodu doğrular; hatırlama çerezi döner. */
async function hatirlaIleGir(k: string) {
  const g = await giris(k); expect(g.json().asama).toBe('kod'); const c = cerez(g, COOKIE_ADI)!;
  const q = await o.ist('GET', '/api/kimlik/kurulum', c);
  const d = await o.ist('POST', '/api/kimlik/dogrula', c, { kod: totpKodu(q.json().gizli, suankiAdim()), hatirla: true });
  expect(d.statusCode).toBe(200);
  return { hc: cerez(d, HATIRLA_COOKIE), oturum: cerez(d, COOKIE_ADI)!, hatirlanabilir: g.json().hatirlanabilir as boolean };
}

describe('Bu cihazı hatırla (BH-1)', () => {
  it('hatırlanan cihazda kod sorulmaz, oturum tamdır; belirteç başka hesapta ve parolasız işe yaramaz; yalnız özeti saklanır', async () => {
    const { hc, oturum, hatirlanabilir } = await hatirlaIleGir('ds');
    expect(hatirlanabilir).toBe(true); expect(hc).toBeTruthy();
    expect((await o.sup.query(`SELECT count(*)::int n FROM guvenilir_cihaz WHERE belirtec_ozeti = $1`, [hc])).rows[0].n).toBe(0);
    const g = await giris('ds', hc); expect(g.json().asama).toBe('tamam');
    const yeni = cerez(g, COOKIE_ADI)!; expect(yeni).not.toBe(oturum);
    expect((await o.ist('GET', '/api/profil', yeni)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT gerekce FROM denetim_izi WHERE aktor_ref = $1 AND eylem = 'Giriş' ORDER BY olay_zamani DESC LIMIT 1`, [o.K.ds])).rows[0].gerekce).toContain('Hatırlanan cihaz');
    expect((await giris('ds', hc, 'Yanlis-Parola-2026!')).statusCode).toBe(401);
    expect((await giris('ds2', hc)).json().asama).toBe('kod');
  });

  it('ayrıcalıklı hesapta cihaz hatırlanmaz', async () => {
    await o.sup.query(`UPDATE kullanici_hesabi SET ayricalikli_mi = true WHERE kimlik = $1`, [o.K.bt]);
    const r = await hatirlaIleGir('bt');
    expect(r.hatirlanabilir).toBe(false); expect(r.hc).toBeUndefined();
    expect((await o.sup.query(`SELECT count(*)::int n FROM guvenilir_cihaz WHERE kullanici_ref = $1`, [o.K.bt])).rows[0].n).toBe(0);
  });

  it('kullanıcı Profil\'den unutturur; parola değişince ve hesap kurtarılınca hatırlanan cihazlar iptal edilir', async () => {
    const a = await hatirlaIleGir('ds2');
    const l = await o.ist('GET', '/api/kimlik/hatirlanan-cihazlar', a.oturum); expect(l.json().length).toBe(1);
    expect((await o.ist('POST', '/api/kimlik/hatirlanan-cihazlar/unut', a.oturum, { kimlik: 'x' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/kimlik/hatirlanan-cihazlar/unut', a.oturum, {})).json().iptal).toBe(1);
    expect((await giris('ds2', a.hc)).json().asama).toBe('kod');

    await o.sup.query(`UPDATE guvenilir_cihaz SET durum = 'Aktif', iptal_nedeni = NULL, iptal_zamani = NULL WHERE kullanici_ref = $1`, [o.K.ds2]);
    expect((await giris('ds2', a.hc)).json().asama).toBe('tamam');
    const yeniParola = 'Yeni-Sinama-Parolasi-2026!';
    expect((await o.ist('POST', '/api/kimlik/parola', a.oturum, { eski: PAROLA, yeni: yeniParola })).statusCode).toBe(200);
    expect((await giris('ds2', a.hc, yeniParola)).json().asama).toBe('kod');
    expect((await o.sup.query(`SELECT iptal_nedeni FROM guvenilir_cihaz WHERE kullanici_ref = $1`, [o.K.ds2])).rows[0].iptal_nedeni).toBe('Parola Değişikliği');

    await o.sup.query(`UPDATE guvenilir_cihaz SET durum = 'Aktif', iptal_nedeni = NULL, iptal_zamani = NULL WHERE kullanici_ref = $1`, [o.K.ds2]);
    await hesapGuvenlikSifirla(o.db, o.K.ds2!);
    expect((await o.sup.query(`SELECT durum, iptal_nedeni FROM guvenilir_cihaz WHERE kullanici_ref = $1`, [o.K.ds2])).rows[0]).toEqual({ durum: 'İptal', iptal_nedeni: 'Hesap Kurtarma' });
  });

  it('süresi dolan cihaz kod sorar', async () => {
    // Doğrulama uygulaması ilk testte kuruldu; aynı cihaz yeniden etkinleştirilip süresi geçmiş yapılır.
    const hc = 'suresi-dolan-cihaz-belirteci';
    await hatirlananCihazAc(o.db, o.K.ds!, ozet(hc), KURAL.hatirlananCihazGun, '127.0.0.1');
    expect((await giris('ds', hc)).json().asama).toBe('tamam');
    await o.sup.query(`UPDATE guvenilir_cihaz SET son_gecerlilik = now() - interval '1 minute' WHERE kullanici_ref = $1`, [o.K.ds]);
    expect((await giris('ds', hc)).json().asama).toBe('kod');
  });
});
