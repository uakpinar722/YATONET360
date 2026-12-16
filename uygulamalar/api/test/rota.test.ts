import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ortamKur, type Ortam } from './yardimci.js';

// SYH-1A (CEO 15.12.2026): yer seçimi, rota hizmetiyle km ve güzergâhtaki köprü/tünel/otoyol geçiş ücreti. Rota hizmeti test içinde OSRM uyumlu sahte sunucudur.
let o: Ortam; let osrm: Server; let adres = '';
beforeAll(async () => {
  o = await ortamKur('yatonet360_test_rota', { ds: 'Dosya Sorumlusu', ids: 'İdari İşler Sorumlusu' });
  osrm = createServer((_q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ code: 'Ok', routes: [{ distance: 98765, duration: 5400, geometry: { coordinates: [[29.92928, 40.76499], [29.95, 40.45], [29.97932, 40.14192]] } }] })); });
  await new Promise<void>((t) => osrm.listen(0, '127.0.0.1', () => t())); adres = `http://127.0.0.1:${(osrm.address() as AddressInfo).port}`;
}, 180_000);
afterAll(async () => { osrm.close(); await o.kapat(); });

describe('rota ve geçiş ücreti (SYH-1A)', () => {
  it('yer seçimi: boş aramada il merkezleri, yazınca öneri', async () => {
    const ds = await o.gir('ds');
    const bos = (await o.ist('GET', '/api/yer/ara?q=', ds)).json() as { etiket: string; tur: string }[];
    expect(bos.length).toBe(81); expect(bos.every((x) => ['İl Merkezi', 'Başkent'].includes(x.tur))).toBe(true);
    expect(((await o.ist('GET', '/api/yer/ara?q=izmi', ds)).json() as { etiket: string }[]).map((x) => x.etiket)).toContain('İzmit, Kocaeli');
    // CEO 16.12.2026: tek harfte de süzülür (il merkezlerinin tamamı değil, o harfle başlayanlar).
    const tek = (await o.ist('GET', '/api/yer/ara?q=m', ds)).json() as { etiket: string }[]; expect(tek.length).toBeGreaterThan(0); expect(tek.every((x) => /(^|[ ,] ?)M/i.test(x.etiket))).toBe(true); expect(tek.map((x) => x.etiket)).not.toContain('Adana');
  });
  it('hizmet tanımlı değilse km elle girilir; listede olmayan yer reddedilir', async () => {
    const ds = await o.gir('ds'); const once = process.env.ROTA_ADRESI; delete process.env.ROTA_ADRESI;
    try {
      expect((await o.ist('POST', '/api/rota/hesapla', ds, { noktalar: ['İzmit, Kocaeli', 'Bilecik'] })).json()).toMatchObject({ hizmet: false });
      expect((await o.ist('POST', '/api/rota/hesapla', ds, { noktalar: ['İzmit, Kocaeli', 'Uydurma Yer'] })).statusCode).toBe(400);
    } finally { if (once !== undefined) process.env.ROTA_ADRESI = once; }
  });
  it('tarifeyi İdari İşler girer; güzergâhın geçtiği köprü ve otoyol kesimi ücreti eklenir, uzaktaki eklenmez', async () => {
    const ds = await o.gir('ds'); const ids = await o.gir('ids');
    const T = { ad: 'Deneme Köprüsü', tur: 'Köprü', girisYeri: 'İzmit, Kocaeli', ucretTl: 100, yururluk: '2026-01-01', kaynak: 'Deneme tarifesi' };
    expect((await o.ist('POST', '/api/gecis-ucreti', ds, T)).statusCode).toBe(404);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, kaynak: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, tur: 'Otoyol Kesimi', ad: 'Eksik Kesim' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, T)).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ad: 'Deneme Otoyolu', tur: 'Otoyol Kesimi', girisYeri: 'İzmit, Kocaeli', cikisYeri: 'Bilecik', ucretTl: 250.5, yururluk: '2026-01-01', kaynak: 'Deneme tarifesi' })).statusCode).toBe(200);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, ad: 'Uzak Köprü', girisYeri: 'Adana' })).statusCode).toBe(200);
    process.env.ROTA_ADRESI = adres;
    try {
      const r = (await o.ist('POST', '/api/rota/hesapla', ds, { noktalar: ['İzmit, Kocaeli', 'Bilecik'] })).json();
      expect(r).toMatchObject({ hizmet: true, km: 98.8, sureDk: 90, gecisTl: 350.5 });
      expect(r.gecisler.map((x: { ad: string }) => x.ad).sort()).toEqual(['Deneme Köprüsü', 'Deneme Otoyolu']);
    } finally { delete process.env.ROTA_ADRESI; }
    // DNT-102/103: boş ücret 0 sayılmaz; takvimde olmayan tarih 400 (500 değil).
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, ad: 'Boş Ücret', ucretTl: null })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, ad: 'Boş Ücret', ucretTl: '' })).statusCode).toBe(400);
    expect((await o.ist('POST', '/api/gecis-ucreti', ids, { ...T, ad: 'Hatalı Tarih', yururluk: '2026-13-45' })).statusCode).toBe(400);
    // DNT-104: özel araçta km ve geçiş ücreti tarayıcıdan gelen değerle değil sunucudaki rota hesabıyla kaydedilir.
    const yarin = new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10);
    const oa = async () => (await o.sup.query(`SELECT mesafe_km::float8 km, gecis_tl::float8 tl FROM ozel_arac_onayi WHERE gerekce = 'DNT-104' ORDER BY olusturma_zamani DESC LIMIT 1`)).rows[0];
    expect((await o.ist('POST', '/api/ozel-arac-onayi', ds, { tarih: yarin, guzergah: 'İzmit, Kocaeli → Bilecik', gerekce: 'DNT-104', mesafeKm: 5, gecisTl: 99999 })).statusCode).toBe(200);
    expect(await oa()).toEqual({ km: 5, tl: null }); // hizmet yokken km elle, geçiş ücreti kaydedilmez
    process.env.ROTA_ADRESI = adres;
    try {
      expect((await o.ist('POST', '/api/ozel-arac-onayi', ds, { tarih: yarin, guzergah: 'İzmit, Kocaeli → Bilecik', gerekce: 'DNT-104', mesafeKm: 5, gecisTl: 99999 })).statusCode).toBe(200);
      expect(await oa()).toEqual({ km: 98.8, tl: 350.5 });
    } finally { delete process.env.ROTA_ADRESI; }
    const l = (await o.ist('GET', '/api/gecis-ucretleri', ids)).json(); expect(l.duzenler).toBe(true); expect(l.tarife).toHaveLength(3);
    const k = l.tarife.find((x: { ad: string }) => x.ad === 'Uzak Köprü').kimlik as string;
    expect((await o.ist('POST', `/api/gecis-ucreti/${k}/kaldir`, ids, {})).statusCode).toBe(200);
    expect((await o.ist('POST', `/api/gecis-ucreti/${k}/kaldir`, ids, {})).statusCode).toBe(404);
  });
});
