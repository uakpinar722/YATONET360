import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anahtarla } from '../src/yat.js';
import { ortamKur, type Ortam } from './yardimci.js';

// DNT-93: istekten gelen değer düz nesnede anahtar olarak aranırken "constructor", "__proto__", "toString" gibi
// her nesnede bulunan adlar listede varmış gibi geçiyordu (500, geçersiz SQL sütunu, herkese açık formda tanımsız rol).
let o: Ortam;
const ID = '00000000-0000-4000-8000-000000000001';
const KOTU = ['constructor', '__proto__', 'toString', 'hasOwnProperty'];
beforeAll(async () => { o = await ortamKur('yatonet360_test_anahtar', { ds: 'Dosya Sorumlusu', ust: 'CEO', btm: 'Bilgi İşlem Uzmanı' }); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('nesne anahtarı denetimi (DNT-93)', () => {
  it('anahtarla yalnız nesnenin kendi anahtarını döner', () => {
    const t: Record<string, number> = { a: 1 };
    expect(anahtarla(t, 'a')).toBe(1);
    for (const k of [...KOTU, 'b', undefined, null, 5, ['a']]) expect(anahtarla(t, k)).toBeUndefined();
  });

  it('herkese açık talep formunda bilinmeyen konu Diğer olur', async () => {
    const r = await o.ist('POST', '/api/iletisim/gelen-talep', undefined, { konu: 'constructor', adSoyad: 'Ad Soyad', eposta: 'a@deneme.yatonet.local', mesaj: 'Mesaj' });
    expect(r.statusCode, r.body).toBe(200);
    expect((await o.sup.query(`SELECT konu FROM gelen_talep WHERE talep_no = $1`, [r.json().talepNo])).rows[0].konu).toBe('Diğer');
  });

  it('seçim listeli uçlar prototip adlarını reddeder', async () => {
    const bim = await o.gir('btm'); const ceo = await o.gir('ust'); const ds = await o.gir('ds');
    await o.dosyaAc(); const taraf = (await o.sup.query(`SELECT kimlik FROM taraf LIMIT 1`)).rows[0].kimlik;
    for (const k of KOTU) {
      expect((await o.ist('POST', `/api/guvenlik/alarm/${ID}/adim`, bim, { adim: k })).statusCode, k).toBe(400);
      expect((await o.ist('POST', '/api/sirket-bilgisi', ceo, { anahtar: k, deger: 'x' })).statusCode, k).toBe(400);
      expect((await o.ist('GET', `/api/veri-profili/${k}`, bim)).statusCode, k).toBe(404);
      expect((await o.ist('GET', `/api/is-kurali/is-turu/${ID}?oncelik=${k}`, ds)).statusCode, k).toBe(400);
      expect((await o.ist('POST', '/api/veri-duzeltme-talebi', ds, { nesneTuru: k, nesne: taraf, alan: 'Adres', dogruDeger: 'x', kaynak: 'x' })).statusCode, k).toBe(400);
      expect((await o.ist('POST', '/api/veri-duzeltme-talebi', ds, { nesneTuru: 'Taraf', nesne: taraf, alan: k, dogruDeger: 'x', kaynak: 'x' })).statusCode, k).toBe(400);
      expect((await o.ist('POST', '/api/nobet/cagri', ds, { hat: k, arayan: 'x', ozet: 'x' })).statusCode, k).toBe(400);
      expect((await o.ist('POST', '/api/olay-komutasi', ds, { tur: k, ozet: 'x' })).statusCode, k).toBe(400);
    }
  });
});
