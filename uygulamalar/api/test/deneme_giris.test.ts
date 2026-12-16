import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE_ADI } from '../src/ayarlar.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DGR-1 (CEO 16.12.2026): deneme ortamında hazır deneme kişileriyle SMS/doğrulama kodu olmadan giriş; üretimde ve kod tanımsızken kapalı.
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_dgr1', { ds: 'Dosya Sorumlusu' }); }, 180_000);
afterAll(async () => { await o.kapat(); });
const ESKI = { ortam: process.env.YATONET_ORTAM, kod: process.env.DENEME_GIRIS_KODU };
afterEach(() => { process.env.YATONET_ORTAM = ESKI.ortam; if (ESKI.kod === undefined) delete process.env.DENEME_GIRIS_KODU; else process.env.DENEME_GIRIS_KODU = ESKI.kod; });
const KOD = 'DENEME-KOD-123';

describe('Deneme girişi (DGR-1)', () => {
  it('kod tanımsızken ve üretimde uç nokta yoktur (404)', async () => {
    delete process.env.DENEME_GIRIS_KODU;
    expect((await o.ist('GET', '/api/deneme/giris')).statusCode).toBe(404);
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'uretim';
    expect((await o.ist('GET', '/api/deneme/giris')).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(404);
  });

  it('doğru kodla deneme hesabına oturum açılır; hatalı kod ve deneme dışı hesap reddedilir; iz kaydı yazılır', async () => {
    process.env.DENEME_GIRIS_KODU = KOD; process.env.YATONET_ORTAM = 'gelistirme';
    const l = (await o.ist('GET', '/api/deneme/giris')).json(); expect(l.acik).toBe(true);
    expect(l.hesaplar.some((x: { e_posta: string }) => x.e_posta === 'ds@deneme.yatonet.local')).toBe(true);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: 'YANLIS', eposta: 'ds@deneme.yatonet.local' })).statusCode).toBe(401);
    expect((await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ceo@lgm.com.tr' })).statusCode).toBe(400);
    const r = await o.ist('POST', '/api/deneme/giris', undefined, { kod: KOD, eposta: 'ds@deneme.yatonet.local' }); expect(r.statusCode, r.body).toBe(200);
    const c = r.cookies.find((x: { name: string }) => x.name === COOKIE_ADI)?.value as string; expect(c).toBeTruthy();
    expect((await o.ist('GET', '/api/ben', c)).statusCode).toBe(200);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarılı' AND aktor_ref = $1`, [o.K.ds])).rows[0].n).toBe(1);
    expect((await o.sup.query(`SELECT count(*)::int n FROM denetim_izi WHERE eylem = 'Deneme Girişi' AND sonuc = 'Başarısız'`)).rows[0].n).toBeGreaterThan(0);
  });
});
