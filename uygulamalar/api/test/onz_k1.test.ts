import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bildir } from '../src/bildirim.js';
import { rolId } from '../src/ihbar.js';
import { kartAc } from '../src/is_motoru.js';
import { ortamKur, type Ortam } from './yardimci.js';

/** ONZ-K1 (CEO 24.12.2026, A): "Rolü Önizle" hesabının (rol-…@deneme.yatonet.local) Bugün ekranına hiçbir kart düşmez; sayaç ve bildirim de boş kalır. */
const KADRO = { ds: 'Dosya Sorumlusu', tm: 'Teknik Müdür', tod: 'Teknik ve Operasyon Direktörü', 'rol-onz-tm': 'Teknik Müdür' };
let o: Ortam;
beforeAll(async () => { o = await ortamKur('yatonet360_test_onzk1', KADRO); }, 120_000);
afterAll(async () => { await o.kapat(); });

describe('ONZ-K1 önizleme hesabının Bugün ekranı', () => {
  it('rol kuyruğuna ve onay zincirine açılan kart önizleme hesabına düşmez; gerçek rol sahibine düşer', async () => {
    const tm = await rolId(o.db, 'Teknik Müdür'); const p = o.K['rol-onz-tm']!;
    const g = await kartAc(o.db, { tur: 'ONZ Görevi', kategori: 'gorev', baslik: 'ONZ-K1 rol kuyruğu görevi', sahipRol: tm, sonZaman: new Date(Date.now() + 3_600_000) });
    const on = await kartAc(o.db, { tur: 'ONZ Onayı', baslik: 'ONZ-K1 onay', hazirlayan: o.K.ds!, zincir: [tm] });
    const gercek = (await o.ist('GET', '/api/bugun', await o.gir('tm'))).json();
    expect(gercek.gorev.map((x: { kimlik: string }) => x.kimlik)).toContain(g);
    expect(gercek.onay.map((x: { kimlik: string }) => x.kimlik)).toContain(on);
    const r = await o.ist('GET', '/api/bugun', await o.gir('rol-onz-tm')); expect(r.statusCode, r.body).toBe(200);
    const v = r.json();
    expect([...v.onay, ...v.islem, ...v.gorev, ...v.iade, ...v.gonderilmis, ...v.sureUyarilari, ...v.takvim]).toEqual([]);
    expect(v.okunmamisBildirim).toBe(0);
    expect((await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1`, [p])).rows[0].n).toBe(0);
    const h = (await o.ist('GET', '/api/hatirlatmalar', await o.gir('rol-onz-tm'))).json(); expect(h.kayitlar).toEqual([]);
  });
  it('bildirim önizleme hesabına yazılmaz; aynı bildirim gerçek kişiye yazılır', async () => {
    const p = o.K['rol-onz-tm']!;
    await bildir(o.db, { olay: 'onz-k1-deneme', kullanicilar: [o.K.tm!, p], baslik: 'ONZ-K1 Deneme' });
    const n = async (k: string) => (await o.sup.query(`SELECT count(*)::int n FROM bildirim WHERE kullanici_ref = $1 AND olay_anahtari = 'onz-k1-deneme'`, [k])).rows[0].n;
    expect(await n(o.K.tm!)).toBe(1); expect(await n(p)).toBe(0);
  });
});
